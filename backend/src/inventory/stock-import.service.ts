import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  ImportStatus,
  InventoryMovementType,
  Prisma,
  StockAdjustmentMode,
  StockEntryType,
} from '@prisma/client';
import csvParser from 'csv-parser';
import * as ExcelJS from 'exceljs';
import { Readable } from 'stream';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { createPaginatedResponse } from '../common/pagination/pagination.dto';
import { PrismaService } from '../database/prisma.service';
import { ConfirmStockImportDto } from './dto/inventory.dto';
import { InventoryService } from './inventory.service';

export interface ParsedStockImportRow {
  rowNumber: number;
  sku: string;
  variantId?: string;
  productName?: string;
  variantName?: string;
  currentStock?: number;
  quantity: number;
  entryType: string;
  normalizedEntryType?: StockEntryType;
  notes?: string;
  batchNumber?: string;
  manufacturingDate?: string;
  expiryDate?: string;
  isValid: boolean;
  errors: string[];
}

const ENTRY_TYPE_ALIASES: Record<string, StockEntryType> = {
  OPENING_STOCK: StockEntryType.OPENING_STOCK,
  'OPENING STOCK': StockEntryType.OPENING_STOCK,
  PURCHASE: StockEntryType.PURCHASE_STOCK,
  PURCHASE_STOCK: StockEntryType.PURCHASE_STOCK,
  'PURCHASE STOCK': StockEntryType.PURCHASE_STOCK,
  'PURCHASE RECEIPT': StockEntryType.PURCHASE_STOCK,
  PRODUCTION: StockEntryType.PRODUCTION_STOCK,
  PRODUCTION_STOCK: StockEntryType.PRODUCTION_STOCK,
  'PRODUCTION STOCK': StockEntryType.PRODUCTION_STOCK,
  ADJUSTMENT: StockEntryType.STOCK_ADJUSTMENT,
  STOCK_ADJUSTMENT: StockEntryType.STOCK_ADJUSTMENT,
  'STOCK ADJUSTMENT': StockEntryType.STOCK_ADJUSTMENT,
  CUSTOMER_RETURN: StockEntryType.CUSTOMER_RETURN,
  'CUSTOMER RETURN': StockEntryType.CUSTOMER_RETURN,
  OTHER_ADDITION: StockEntryType.OTHER_ADDITION,
  'OTHER STOCK ADDITION': StockEntryType.OTHER_ADDITION,
  'OTHER ADDITION': StockEntryType.OTHER_ADDITION,
};

@Injectable()
export class StockImportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventoryService: InventoryService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async generateTemplate(format: 'xlsx' | 'csv'): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'DAMIRA by Gupta';
    const sheet = workbook.addWorksheet('Stock Import Template', {
      views: [{ state: 'frozen', ySplit: 1 }],
    });

    sheet.columns = [
      { header: 'SKU *', key: 'sku', width: 22 },
      { header: 'Product Name', key: 'productName', width: 28 },
      { header: 'Variant', key: 'variant', width: 18 },
      { header: 'Quantity *', key: 'quantity', width: 14 },
      { header: 'Entry Type *', key: 'entryType', width: 22 },
      { header: 'Notes', key: 'notes', width: 30 },
      { header: 'Batch Number', key: 'batchNumber', width: 18 },
      { header: 'Manufacturing Date (YYYY-MM-DD)', key: 'manufacturingDate', width: 24 },
      { header: 'Expiry Date (YYYY-MM-DD)', key: 'expiryDate', width: 22 },
    ];

    sheet.getRow(1).eachCell((cell) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF5B21B6' } };
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
    });

    // Populate with actual existing active SKUs (quantity blank/0 placeholder) so user can fill quickly
    const existingVariants = await this.prisma.productVariant.findMany({
      where: { isActive: true, product: { isArchived: false } },
      take: 25,
      orderBy: [{ product: { name: 'asc' } }, { sku: 'asc' }],
      include: { product: { select: { name: true } } },
    });

    if (existingVariants.length > 0) {
      for (const v of existingVariants) {
        sheet.addRow({
          sku: v.sku,
          productName: v.product.name,
          variant: v.name,
          quantity: 0,
          entryType: 'Opening Stock',
          notes: '',
          batchNumber: '',
          manufacturingDate: '',
          expiryDate: '',
        });
      }
    } else {
      sheet.addRow({
        sku: 'DM-MNG-050',
        productName: 'Mango Powder',
        variant: '50g',
        quantity: 100,
        entryType: 'Opening Stock',
        notes: 'Initial stock',
        batchNumber: '',
        manufacturingDate: '',
        expiryDate: '',
      });
    }

    if (format === 'csv') {
      return Buffer.from(await workbook.csv.writeBuffer());
    }
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  async parseAndValidate(
    fileBuffer: Buffer,
    fileName: string,
    warehouseId?: string,
  ): Promise<{
    fileName: string;
    fileFormat: string;
    totalRows: number;
    validRows: number;
    invalidRows: number;
    rows: ParsedStockImportRow[];
  }> {
    const ext = fileName.toLowerCase().endsWith('.csv') ? 'csv' : 'xlsx';
    const rawRows =
      ext === 'csv'
        ? await this.parseCsv(fileBuffer)
        : await this.parseExcel(fileBuffer);

    if (!rawRows.length) {
      throw new BadRequestException('Uploaded file contains no data rows.');
    }

    const resolvedWhId = await this.inventoryService.resolveWarehouseId(warehouseId);
    const variants = await this.prisma.productVariant.findMany({
      include: {
        product: { select: { id: true, name: true, isArchived: true } },
        warehouseBalances: { where: { warehouseId: resolvedWhId } },
        inventory: true,
        movements: {
          where: {
            movementType: { not: InventoryMovementType.REVERSAL },
            reversals: { none: {} },
          },
          take: 1,
          select: { id: true },
        },
      },
    });

    const variantBySku = new Map(variants.map((v) => [v.sku.toUpperCase(), v]));
    const seenKeys = new Set<string>();
    const parsed: ParsedStockImportRow[] = [];

    for (let i = 0; i < rawRows.length; i++) {
      const r = rawRows[i];
      const rowNumber = i + 2;
      const skuRaw = this.pickField(r, ['SKU *', 'SKU', 'sku', 'Variant SKU']);
      const productName = this.pickField(r, ['Product Name', 'productName', 'Product']);
      const variantName = this.pickField(r, ['Variant', 'Variant Name', 'variantName']);
      const qtyRaw = this.pickField(r, ['Quantity *', 'Quantity', 'quantity', 'Qty']);
      const entryTypeRaw =
        this.pickField(r, ['Entry Type *', 'Entry Type', 'entryType', 'Type']) || 'Stock Adjustment';
      const notes = this.pickField(r, ['Notes', 'notes']);
      const batchNumber = this.pickField(r, ['Batch Number', 'batchNumber', 'Batch']);
      const mfgDate = this.pickField(r, [
        'Manufacturing Date (YYYY-MM-DD)',
        'Manufacturing Date',
        'manufacturingDate',
      ]);
      const expDate = this.pickField(r, [
        'Expiry Date (YYYY-MM-DD)',
        'Expiry Date',
        'expiryDate',
      ]);

      const errors: string[] = [];
      const sku = skuRaw.trim().toUpperCase();
      if (!sku) {
        errors.push('SKU is required.');
      }

      const matchedVariant = sku ? variantBySku.get(sku) : undefined;
      if (sku && !matchedVariant) {
        errors.push(`SKU "${sku}" does not exist in the product catalogue.`);
      } else if (matchedVariant?.product.isArchived) {
        errors.push(`SKU "${sku}" belongs to an archived product.`);
      }

      const dupKey = `${sku}::${batchNumber.trim().toUpperCase()}`;
      if (sku) {
        if (seenKeys.has(dupKey)) {
          errors.push(`Duplicate SKU "${sku}"${batchNumber ? ` (batch ${batchNumber})` : ''} found in import file.`);
        }
        seenKeys.add(dupKey);
      }

      const qtyNum = Number(qtyRaw);
      if (qtyRaw === '' || !Number.isFinite(qtyNum) || !Number.isInteger(qtyNum) || qtyNum < 0) {
        errors.push(`Quantity "${qtyRaw}" must be a valid non-negative whole number.`);
      }

      const normalizedType = ENTRY_TYPE_ALIASES[entryTypeRaw.trim().toUpperCase()];
      if (!normalizedType) {
        errors.push(
          `Entry Type "${entryTypeRaw}" is invalid. Allowed: Opening Stock, Purchase Stock, Production Stock, Stock Adjustment, Customer Return, Other Stock Addition.`,
        );
      }

      if (
        normalizedType === StockEntryType.OPENING_STOCK &&
        matchedVariant &&
        matchedVariant.movements.length > 0
      ) {
        errors.push(
          `SKU "${sku}" already has stock ledger history; Opening Stock cannot be applied twice.`,
        );
      }

      if (mfgDate && Number.isNaN(Date.parse(mfgDate))) {
        errors.push(`Invalid Manufacturing Date "${mfgDate}". Use YYYY-MM-DD.`);
      }
      if (expDate && Number.isNaN(Date.parse(expDate))) {
        errors.push(`Invalid Expiry Date "${expDate}". Use YYYY-MM-DD.`);
      }

      const currentStock = matchedVariant
        ? (matchedVariant.warehouseBalances[0]?.onHandQuantity ??
          matchedVariant.inventory?.onHandStock ??
          0)
        : undefined;

      parsed.push({
        rowNumber,
        sku,
        variantId: matchedVariant?.id,
        productName: matchedVariant?.product.name || productName,
        variantName: matchedVariant?.name || variantName,
        currentStock,
        quantity: Number.isFinite(qtyNum) ? Math.trunc(qtyNum) : 0,
        entryType: entryTypeRaw.trim(),
        normalizedEntryType: normalizedType,
        notes: notes || undefined,
        batchNumber: batchNumber ? batchNumber.trim().toUpperCase() : undefined,
        manufacturingDate: mfgDate || undefined,
        expiryDate: expDate || undefined,
        isValid: errors.length === 0,
        errors,
      });
    }

    const validRows = parsed.filter((r) => r.isValid).length;
    return {
      fileName,
      fileFormat: ext.toUpperCase(),
      totalRows: parsed.length,
      validRows,
      invalidRows: parsed.length - validRows,
      rows: parsed,
    };
  }

  async confirmImport(dto: ConfirmStockImportDto, userId: string) {
    if (!dto.rows.length) {
      throw new BadRequestException('No import rows were provided.');
    }

    const warehouseId = await this.inventoryService.resolveWarehouseId(dto.warehouseId);

    if (dto.idempotencyKey) {
      const existingImport = await this.prisma.stockImport.findFirst({
        where: {
          fileName: dto.fileName,
          uploadedById: userId,
          status: ImportStatus.COMPLETED,
          stockEntryId: { not: null },
        },
        orderBy: { createdAt: 'desc' },
      });
      const existingEntry = await this.prisma.stockEntry.findUnique({
        where: { idempotencyKey: dto.idempotencyKey },
      });
      if (existingEntry && existingImport) {
        throw new ConflictException('Duplicate import submission detected. This file has already been posted.');
      }
    }

    const invalidRows = dto.rows.filter((r) => !r.isValid || r.errors.length > 0);
    if (invalidRows.length > 0) {
      const failedImport = await this.prisma.stockImport.create({
        data: {
          fileName: dto.fileName,
          fileSize: dto.fileSize || 0,
          fileFormat: dto.fileName.toLowerCase().endsWith('.csv') ? 'CSV' : 'XLSX',
          warehouseId,
          status: ImportStatus.FAILED,
          totalRecords: dto.rows.length,
          successRecords: 0,
          failedRecords: invalidRows.length,
          uploadedById: userId,
          completedAt: new Date(),
          errors: {
            create: invalidRows.map((r) => ({
              rowNumber: r.rowNumber,
              rawRowData: r as unknown as Prisma.InputJsonValue,
              errorCode: 'VALIDATION_FAILED',
              errorReason: r.errors.join('; ') || 'Invalid row',
            })),
          },
        },
      });

      return {
        posted: false,
        importId: failedImport.id,
        totalRecords: dto.rows.length,
        successRecords: 0,
        failedRecords: invalidRows.length,
        stockEntries: [],
        message: `${invalidRows.length} invalid row(s) detected. Nothing was posted. Download the error report to fix invalid rows.`,
      };
    }

    // Group valid rows by normalized EntryType so each type gets its own atomic StockEntry
    const variants = await this.prisma.productVariant.findMany({
      where: { sku: { in: dto.rows.map((r) => r.sku.trim().toUpperCase()) } },
      select: { id: true, sku: true },
    });
    const skuMap = new Map(variants.map((v) => [v.sku.toUpperCase(), v.id]));

    const grouped = new Map<StockEntryType, typeof dto.rows>();
    for (const row of dto.rows) {
      const type = ENTRY_TYPE_ALIASES[row.entryType.trim().toUpperCase()];
      if (!type) {
        throw new BadRequestException(`Invalid entry type on row ${row.rowNumber}: ${row.entryType}`);
      }
      if (!skuMap.has(row.sku.trim().toUpperCase())) {
        throw new BadRequestException(`Unknown SKU on row ${row.rowNumber}: ${row.sku}`);
      }
      const bucket = grouped.get(type) || [];
      bucket.push(row);
      grouped.set(type, bucket);
    }

    const createdEntries: { id: string; referenceNumber: string; entryType: StockEntryType }[] = [];
    for (const [entryType, rows] of grouped.entries()) {
      const key = dto.idempotencyKey ? `${dto.idempotencyKey}-${entryType}` : undefined;
      const entry = await this.inventoryService.createStockEntry(
        {
          entryType,
          warehouseId,
          externalReference: dto.fileName,
          notes: dto.notes || `Imported from ${dto.fileName}`,
          idempotencyKey: key,
          postImmediately: true,
          items: rows.map((row) => ({
            variantId: skuMap.get(row.sku.trim().toUpperCase())!,
            adjustmentMode:
              entryType === StockEntryType.OPENING_STOCK || entryType === StockEntryType.STOCK_ADJUSTMENT
                ? StockAdjustmentMode.SET_ACTUAL
                : StockAdjustmentMode.DELTA,
            enteredQuantity: row.quantity,
            reason: `Excel/CSV Import (${dto.fileName})`,
            notes: row.notes,
            batchNumber: row.batchNumber,
            manufacturingDate: row.manufacturingDate,
            expiryDate: row.expiryDate,
          })),
        },
        userId,
        true,
      );
      createdEntries.push({
        id: entry.id,
        referenceNumber: entry.referenceNumber,
        entryType: entry.entryType,
      });
    }

    const completedImport = await this.prisma.stockImport.create({
      data: {
        fileName: dto.fileName,
        fileSize: dto.fileSize || 0,
        fileFormat: dto.fileName.toLowerCase().endsWith('.csv') ? 'CSV' : 'XLSX',
        warehouseId,
        status: ImportStatus.COMPLETED,
        totalRecords: dto.rows.length,
        successRecords: dto.rows.length,
        failedRecords: 0,
        stockEntryId: createdEntries[0]?.id || null,
        uploadedById: userId,
        completedAt: new Date(),
      },
    });

    await this.auditLogsService.log({
      userId,
      action: 'STOCK_IMPORT_COMPLETED',
      module: 'INVENTORY',
      recordId: completedImport.id,
      newValues: { fileName: dto.fileName, records: dto.rows.length, entries: createdEntries },
    });

    return {
      posted: true,
      importId: completedImport.id,
      totalRecords: dto.rows.length,
      successRecords: dto.rows.length,
      failedRecords: 0,
      stockEntries: createdEntries,
      message: `Successfully posted ${dto.rows.length} SKU stock row(s).`,
    };
  }

  async getHistory(page = 1, limit = 15) {
    const p = Math.max(1, page);
    const l = Math.max(1, Math.min(100, limit));
    const [rows, total] = await Promise.all([
      this.prisma.stockImport.findMany({
        skip: (p - 1) * l,
        take: l,
        orderBy: { createdAt: 'desc' },
        include: {
          warehouse: { select: { id: true, code: true, name: true } },
          uploadedBy: { select: { id: true, username: true } },
        },
      }),
      this.prisma.stockImport.count(),
    ]);
    return createPaginatedResponse(rows, total, p, l);
  }

  async generateErrorReport(importId: string): Promise<Buffer> {
    const imp = await this.prisma.stockImport.findUnique({
      where: { id: importId },
      include: { errors: { orderBy: { rowNumber: 'asc' } } },
    });
    if (!imp) throw new NotFoundException('Stock import log not found.');

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Import Errors');
    sheet.columns = [
      { header: 'Row #', key: 'rowNumber', width: 10 },
      { header: 'SKU', key: 'sku', width: 20 },
      { header: 'Error Code', key: 'errorCode', width: 20 },
      { header: 'Error Reason', key: 'errorReason', width: 60 },
    ];
    sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDC2626' } };

    for (const err of imp.errors) {
      const raw = (err.rawRowData || {}) as Record<string, unknown>;
      sheet.addRow({
        rowNumber: err.rowNumber,
        sku: String(raw['sku'] || ''),
        errorCode: err.errorCode,
        errorReason: err.errorReason,
      });
    }

    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  private async parseExcel(buffer: Buffer): Promise<Record<string, unknown>[]> {
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
    const sheet = workbook.worksheets[0];
    if (!sheet) return [];

    const headers: string[] = [];
    const rows: Record<string, unknown>[] = [];
    sheet.eachRow((row, rowIdx) => {
      if (rowIdx === 1) {
        row.eachCell((cell, colIdx) => {
          headers[colIdx] = String(cell.value ?? '').trim();
        });
      } else {
        const obj: Record<string, unknown> = {};
        let hasValue = false;
        headers.forEach((h, colIdx) => {
          if (!h) return;
          const val = row.getCell(colIdx).value;
          const normalized =
            val && typeof val === 'object' && 'text' in val
              ? String((val as { text: string }).text)
              : val instanceof Date
                ? val.toISOString().slice(0, 10)
                : val ?? '';
          if (String(normalized).trim() !== '') hasValue = true;
          obj[h] = normalized;
        });
        if (hasValue) rows.push(obj);
      }
    });
    return rows;
  }

  private parseCsv(buffer: Buffer): Promise<Record<string, unknown>[]> {
    return new Promise((resolve, reject) => {
      const results: Record<string, unknown>[] = [];
      Readable.from(buffer)
        .pipe(csvParser())
        .on('data', (data: Record<string, unknown>) => results.push(data))
        .on('end', () => resolve(results))
        .on('error', (err: Error) => reject(err));
    });
  }

  private pickField(row: Record<string, unknown>, keys: string[]): string {
    for (const k of keys) {
      if (row[k] !== undefined && row[k] !== null) {
        return String(row[k]).trim();
      }
    }
    return '';
  }
}
