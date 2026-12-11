import { Injectable, BadRequestException, Logger } from '@nestjs/common';
import * as ExcelJS from 'exceljs';
import { Readable } from 'stream';
import csvParser from 'csv-parser';
import { PrismaService } from '../database/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { OrdersService } from '../orders/orders.service';
import {
  ImportStatus,
  OrderStatus,
  OrderType,
  PaymentMethod,
} from '@prisma/client';

export interface ParsedOrderRow {
  rowNumber: number;
  externalOrderId?: string;
  orderDate?: string;
  channelCode: string;
  orderType: OrderType;
  customerIdentifier: string;
  customerName?: string;
  customerEmail?: string;
  addressLine1?: string;
  cityName?: string;
  stateName?: string;
  postalCode?: string;
  sku: string;
  quantity: number;
  unitPrice?: number;
  lineDiscount: number;
  orderDiscount: number;
  shippingCost: number;
  paymentMethod: PaymentMethod;
  advancePaid: number;
  orderStatus: OrderStatus;
  notes?: string;
  // Resolved IDs for preview/execution
  resolvedCustomerId?: string;
  resolvedCustomerLabel?: string;
  resolvedVariantId?: string;
  resolvedProductName?: string;
  resolvedStateId?: string;
  resolvedCityId?: string;
  groupKey: string;
  isValid: boolean;
  errors: string[];
}

export interface GroupedOrderPreview {
  groupKey: string;
  externalOrderId?: string;
  channelCode: string;
  customerLabel: string;
  itemCount: number;
  totalUnits: number;
  estimatedTotal: number;
  isValid: boolean;
  errors: string[];
}

@Injectable()
export class OrderImportService {
  private readonly logger = new Logger(OrderImportService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ordersService: OrdersService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async generateSampleTemplate(format: 'xlsx' | 'csv'): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'DAMIRA by Gupta';
    const sheet = workbook.addWorksheet('Bulk Orders Import', {
      views: [{ state: 'frozen', ySplit: 1 }],
    });

    sheet.columns = [
      { header: 'External Order ID', key: 'externalOrderId', width: 22 },
      { header: 'Order Date (YYYY-MM-DD)', key: 'orderDate', width: 22 },
      { header: 'Channel Code *', key: 'channelCode', width: 18 },
      { header: 'Order Type', key: 'orderType', width: 16 },
      { header: 'Customer Code / Mobile *', key: 'customerIdentifier', width: 24 },
      { header: 'Customer Name', key: 'customerName', width: 22 },
      { header: 'Customer Email', key: 'customerEmail', width: 24 },
      { header: 'Address Line 1', key: 'addressLine1', width: 28 },
      { header: 'City', key: 'city', width: 16 },
      { header: 'State', key: 'state', width: 18 },
      { header: 'PIN Code', key: 'postalCode', width: 12 },
      { header: 'SKU *', key: 'sku', width: 20 },
      { header: 'Quantity *', key: 'quantity', width: 12 },
      { header: 'Unit Price (Override)', key: 'unitPrice', width: 20 },
      { header: 'Line Discount', key: 'lineDiscount', width: 14 },
      { header: 'Order Discount', key: 'orderDiscount', width: 14 },
      { header: 'Shipping Cost', key: 'shippingCost', width: 14 },
      { header: 'Payment Method', key: 'paymentMethod', width: 18 },
      { header: 'Advance Paid', key: 'advancePaid', width: 14 },
      { header: 'Order Status', key: 'orderStatus', width: 16 },
      { header: 'Notes', key: 'notes', width: 24 },
    ];

    sheet.getRow(1).eachCell((cell) => {
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: 'FF5B21B6' },
      };
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
      cell.alignment = { vertical: 'middle', horizontal: 'center' };
    });

    sheet.addRow({
      externalOrderId: 'AMZ-2026-10001',
      orderDate: new Date().toISOString().split('T')[0],
      channelCode: 'AMAZON',
      orderType: 'RETAIL',
      customerIdentifier: '9876543210',
      customerName: 'Ananya Verma',
      customerEmail: 'ananya@example.com',
      addressLine1: '18 MG Road, Indiranagar',
      city: 'Bengaluru',
      state: 'Karnataka',
      postalCode: '560038',
      sku: 'DM-MNG-100',
      quantity: 2,
      unitPrice: '',
      lineDiscount: 0,
      orderDiscount: 0,
      shippingCost: 40,
      paymentMethod: 'PAYMENT_GATEWAY',
      advancePaid: 0,
      orderStatus: 'CONFIRMED',
      notes: 'Multi-item order row 1',
    });

    sheet.addRow({
      externalOrderId: 'AMZ-2026-10001',
      orderDate: new Date().toISOString().split('T')[0],
      channelCode: 'AMAZON',
      orderType: 'RETAIL',
      customerIdentifier: '9876543210',
      customerName: 'Ananya Verma',
      customerEmail: 'ananya@example.com',
      addressLine1: '18 MG Road, Indiranagar',
      city: 'Bengaluru',
      state: 'Karnataka',
      postalCode: '560038',
      sku: 'DM-MNG-200',
      quantity: 1,
      unitPrice: '',
      lineDiscount: 10,
      orderDiscount: 0,
      shippingCost: 40,
      paymentMethod: 'PAYMENT_GATEWAY',
      advancePaid: 0,
      orderStatus: 'CONFIRMED',
      notes: 'Multi-item order row 2',
    });

    if (format === 'csv') {
      return Buffer.from(await workbook.csv.writeBuffer());
    }
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  private normalizeEnum<T extends Record<string, string>>(
    enumObj: T,
    raw: string | undefined,
    fallback: T[keyof T],
  ): { value: T[keyof T]; valid: boolean } {
    if (!raw || !raw.trim()) return { value: fallback, valid: true };
    const normalized = raw.trim().toUpperCase().replace(/[\s/-]+/g, '_');
    const match = Object.values(enumObj).find((v) => v === normalized);
    if (match) return { value: match as T[keyof T], valid: true };
    return { value: fallback, valid: false };
  }

  private getCol(raw: Record<string, any>, candidates: string[]): string {
    for (const key of candidates) {
      if (raw[key] !== undefined && raw[key] !== null && String(raw[key]).trim() !== '') {
        return String(raw[key]).trim();
      }
    }
    return '';
  }

  async parseAndValidate(fileBuffer: Buffer, fileName: string) {
    let rawRows: Record<string, any>[] = [];
    const ext = fileName.split('.').pop()?.toLowerCase();

    if (ext === 'xlsx' || ext === 'xls') {
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(fileBuffer as any);
      const sheet = workbook.worksheets[0];
      if (!sheet) throw new BadRequestException('Spreadsheet contains no worksheets.');

      const headers: string[] = [];
      sheet.getRow(1).eachCell((cell, colNumber) => {
        headers[colNumber] = String(cell.value || '').trim();
      });

      sheet.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return;
        const obj: Record<string, any> = {};
        let hasValue = false;
        row.eachCell((cell, colNumber) => {
          const header = headers[colNumber];
          if (header) {
            let val: any = cell.value;
            if (val && typeof val === 'object' && 'text' in val) {
              val = val.text;
            }
            obj[header] = val;
            if (val !== null && val !== undefined && String(val).trim() !== '') {
              hasValue = true;
            }
          }
        });
        if (hasValue) rawRows.push(obj);
      });
    } else if (ext === 'csv') {
      rawRows = await new Promise((resolve, reject) => {
        const list: any[] = [];
        Readable.from(fileBuffer)
          .pipe(csvParser())
          .on('data', (row) => list.push(row))
          .on('end', () => resolve(list))
          .on('error', reject);
      });
    } else {
      throw new BadRequestException('Only .xlsx, .xls, and .csv files are supported.');
    }

    if (rawRows.length === 0) {
      throw new BadRequestException('Uploaded spreadsheet contains no data rows.');
    }

    // Preload lookup maps for high-performance deterministic validation
    const [channels, variants, states, cities, customers] = await Promise.all([
      this.prisma.salesChannel.findMany({ where: { isActive: true } }),
      this.prisma.productVariant.findMany({
        where: { isActive: true },
        include: { product: { select: { id: true, name: true, isArchived: true, isActive: true } } },
      }),
      this.prisma.state.findMany(),
      this.prisma.city.findMany(),
      this.prisma.customer.findMany({
        where: { isDeleted: false },
        select: { id: true, customerCode: true, firstName: true, lastName: true, mobile: true, email: true },
      }),
    ]);

    const channelMap = new Map(channels.map((c) => [c.code.toUpperCase(), c]));
    const variantBySku = new Map(
      variants
        .filter((v) => !v.product.isArchived && v.product.isActive)
        .map((v) => [v.sku.toUpperCase(), v]),
    );
    const stateMap = new Map<string, string>();
    for (const s of states) {
      stateMap.set(s.name.toLowerCase(), s.id);
      stateMap.set(s.code.toLowerCase(), s.id);
    }
    const cityMap = new Map<string, string>();
    for (const c of cities) {
      cityMap.set(`${c.stateId}:${c.name.toLowerCase()}`, c.id);
      cityMap.set(c.name.toLowerCase(), c.id);
    }

    const custByCode = new Map(customers.map((c) => [c.customerCode.toUpperCase(), c]));
    const custByMobile = new Map(customers.map((c) => [c.mobile.replace(/\D/g, '').slice(-10), c]));
    const custByEmail = new Map(
      customers.filter((c) => c.email).map((c) => [c.email!.toLowerCase(), c]),
    );

    // Query existing externalOrderId + channel pairs in DB
    const existingExternalOrders = await this.prisma.order.findMany({
      where: { externalOrderId: { not: null } },
      select: { channelId: true, externalOrderId: true, orderNumber: true },
    });
    const existingExternalMap = new Map(
      existingExternalOrders.map((o) => [`${o.channelId}:${o.externalOrderId}`, o.orderNumber]),
    );

    const parsedRows: ParsedOrderRow[] = [];

    rawRows.forEach((raw, idx) => {
      const rowNumber = idx + 2;
      const errors: string[] = [];

      const externalOrderId = this.getCol(raw, ['External Order ID', 'externalOrderId']) || undefined;
      const orderDate = this.getCol(raw, ['Order Date (YYYY-MM-DD)', 'Order Date', 'orderDate']) || undefined;
      const channelCodeRaw = this.getCol(raw, ['Channel Code *', 'Channel Code', 'channelCode']);
      const channelCode = channelCodeRaw.toUpperCase();
      const orderTypeRaw = this.getCol(raw, ['Order Type', 'orderType']);
      const customerIdentifier = this.getCol(raw, [
        'Customer Code / Mobile *',
        'Customer Code / Mobile',
        'Customer Mobile',
        'customerIdentifier',
      ]);
      const customerName = this.getCol(raw, ['Customer Name', 'customerName']) || undefined;
      const customerEmail = this.getCol(raw, ['Customer Email', 'customerEmail']) || undefined;
      const addressLine1 = this.getCol(raw, ['Address Line 1', 'addressLine1']) || undefined;
      const cityName = this.getCol(raw, ['City', 'city']) || undefined;
      const stateName = this.getCol(raw, ['State', 'state']) || undefined;
      const postalCode = this.getCol(raw, ['PIN Code', 'Pincode', 'postalCode']) || undefined;
      const sku = this.getCol(raw, ['SKU *', 'SKU', 'sku']).toUpperCase();
      const qtyRaw = this.getCol(raw, ['Quantity *', 'Quantity', 'quantity']);
      const unitPriceRaw = this.getCol(raw, ['Unit Price (Override)', 'Unit Price', 'unitPrice']);
      const lineDiscRaw = this.getCol(raw, ['Line Discount', 'lineDiscount']);
      const orderDiscRaw = this.getCol(raw, ['Order Discount', 'orderDiscount']);
      const shippingRaw = this.getCol(raw, ['Shipping Cost', 'shippingCost']);
      const paymentMethodRaw = this.getCol(raw, ['Payment Method', 'paymentMethod']);
      const advancePaidRaw = this.getCol(raw, ['Advance Paid', 'advancePaid']);
      const statusRaw = this.getCol(raw, ['Order Status', 'orderStatus']);
      const notes = this.getCol(raw, ['Notes', 'notes']) || undefined;

      // Validate channel
      const channel = channelCode ? channelMap.get(channelCode) : undefined;
      if (!channel) {
        errors.push(`Invalid or inactive Channel Code "${channelCodeRaw || '(empty)'}"`);
      }

      // Duplicate check against existing orders
      if (channel && externalOrderId) {
        const dupOrderNum = existingExternalMap.get(`${channel.id}:${externalOrderId}`);
        if (dupOrderNum) {
          errors.push(`Duplicate External Order ID "${externalOrderId}" on ${channel.code} (${dupOrderNum})`);
        }
      }

      // Validate SKU
      const variant = sku ? variantBySku.get(sku) : undefined;
      if (!variant) {
        errors.push(`Active SKU "${sku || '(empty)'}" not found`);
      }

      // Validate quantity
      const quantity = Number(qtyRaw);
      if (!qtyRaw || !Number.isFinite(quantity) || quantity < 1 || !Number.isInteger(quantity)) {
        errors.push(`Invalid Quantity "${qtyRaw}" (must be integer >= 1)`);
      }

      // Validate enums
      const ot = this.normalizeEnum(OrderType, orderTypeRaw, OrderType.RETAIL);
      if (!ot.valid) errors.push(`Invalid Order Type "${orderTypeRaw}"`);

      const pm = this.normalizeEnum(PaymentMethod, paymentMethodRaw, PaymentMethod.COD);
      if (!pm.valid) errors.push(`Invalid Payment Method "${paymentMethodRaw}"`);

      const os = this.normalizeEnum(OrderStatus, statusRaw, OrderStatus.CONFIRMED);
      if (!os.valid) errors.push(`Invalid Order Status "${statusRaw}"`);

      // Validate numbers
      const unitPrice = unitPriceRaw ? Number(unitPriceRaw) : undefined;
      if (unitPrice !== undefined && (!Number.isFinite(unitPrice) || unitPrice < 0)) {
        errors.push(`Invalid Unit Price "${unitPriceRaw}"`);
      }
      const lineDiscount = lineDiscRaw ? Number(lineDiscRaw) : 0;
      const orderDiscount = orderDiscRaw ? Number(orderDiscRaw) : 0;
      const shippingCost = shippingRaw ? Number(shippingRaw) : 0;
      const advancePaid = advancePaidRaw ? Number(advancePaidRaw) : 0;
      if ([lineDiscount, orderDiscount, shippingCost, advancePaid].some((n) => !Number.isFinite(n) || n < 0)) {
        errors.push('Negative or non-numeric discount, shipping, or advance amount');
      }

      // Validate date if given
      if (orderDate && isNaN(Date.parse(orderDate))) {
        errors.push(`Invalid Order Date "${orderDate}"`);
      }

      // Resolve Customer
      let resolvedCustomer = customerIdentifier
        ? custByCode.get(customerIdentifier.toUpperCase()) ||
          custByMobile.get(customerIdentifier.replace(/\D/g, '').slice(-10))
        : undefined;
      if (!resolvedCustomer && customerEmail) {
        resolvedCustomer = custByEmail.get(customerEmail.toLowerCase());
      }
      if (!resolvedCustomer) {
        const cleanDigits = customerIdentifier.replace(/\D/g, '');
        if (cleanDigits.length < 10 || !customerName) {
          errors.push(
            'Customer not found; provide existing Customer Code/Mobile or both 10-digit Mobile & Customer Name to create inline',
          );
        }
      }

      // Resolve Geography if provided
      const resolvedStateId = stateName ? stateMap.get(stateName.toLowerCase()) : undefined;
      const resolvedCityId = cityName
        ? (resolvedStateId ? cityMap.get(`${resolvedStateId}:${cityName.toLowerCase()}`) : undefined) ||
          cityMap.get(cityName.toLowerCase())
        : undefined;

      const groupKey = externalOrderId
        ? `${channelCode}::${externalOrderId}`
        : `ROW-${rowNumber}`;

      parsedRows.push({
        rowNumber,
        externalOrderId,
        orderDate,
        channelCode,
        orderType: ot.value,
        customerIdentifier,
        customerName,
        customerEmail,
        addressLine1,
        cityName,
        stateName,
        postalCode,
        sku,
        quantity: Number.isFinite(quantity) ? quantity : 0,
        unitPrice,
        lineDiscount: Number.isFinite(lineDiscount) ? lineDiscount : 0,
        orderDiscount: Number.isFinite(orderDiscount) ? orderDiscount : 0,
        shippingCost: Number.isFinite(shippingCost) ? shippingCost : 0,
        paymentMethod: pm.value,
        advancePaid: Number.isFinite(advancePaid) ? advancePaid : 0,
        orderStatus: os.value,
        notes,
        resolvedCustomerId: resolvedCustomer?.id,
        resolvedCustomerLabel: resolvedCustomer
          ? `${resolvedCustomer.firstName} ${resolvedCustomer.lastName} (${resolvedCustomer.customerCode})`
          : customerName || customerIdentifier || 'Unknown',
        resolvedVariantId: variant?.id,
        resolvedProductName: variant ? `${variant.product.name} - ${variant.name}` : undefined,
        resolvedStateId,
        resolvedCityId,
        groupKey,
        isValid: errors.length === 0,
        errors,
      });
    });

    // Propagate group errors across rows sharing externalOrderId + channelCode
    const groupMap = new Map<string, ParsedOrderRow[]>();
    for (const row of parsedRows) {
      const list = groupMap.get(row.groupKey) || [];
      list.push(row);
      groupMap.set(row.groupKey, list);
    }

    const groupedOrders: GroupedOrderPreview[] = [];
    for (const [groupKey, groupRows] of groupMap.entries()) {
      const groupErrors = Array.from(new Set(groupRows.flatMap((r) => r.errors)));
      const allValid = groupRows.every((r) => r.isValid);
      if (!allValid) {
        groupRows.forEach((r) => {
          r.isValid = false;
        });
      }
      const head = groupRows[0];
      groupedOrders.push({
        groupKey,
        externalOrderId: head.externalOrderId,
        channelCode: head.channelCode,
        customerLabel: head.resolvedCustomerLabel || head.customerIdentifier,
        itemCount: groupRows.length,
        totalUnits: groupRows.reduce((s, r) => s + (r.quantity || 0), 0),
        estimatedTotal: groupRows.reduce(
          (s, r) => s + Math.max(0, (r.unitPrice ?? 0) * r.quantity - r.lineDiscount),
          head.shippingCost - head.orderDiscount,
        ),
        isValid: allValid,
        errors: groupErrors,
      });
    }

    const validCount = parsedRows.filter((r) => r.isValid).length;
    return {
      rows: parsedRows,
      groupedOrders,
      totalRows: parsedRows.length,
      totalOrders: groupedOrders.length,
      validCount,
      errorCount: parsedRows.length - validCount,
    };
  }

  async executeImport(
    rows: ParsedOrderRow[],
    fileName: string,
    fileSize: number,
    userId: string,
  ) {
    if (!rows || rows.length === 0) {
      throw new BadRequestException('No rows provided to confirm import.');
    }

    const importRecord = await this.prisma.orderImport.create({
      data: {
        fileName,
        fileSize,
        fileFormat: fileName.split('.').pop()?.toUpperCase() || 'XLSX',
        status: ImportStatus.PROCESSING,
        totalRecords: rows.length,
        uploadedById: userId,
      },
    });

    const invalidRows = rows.filter((r) => !r.isValid);
    let successRowCount = 0;
    let failedRowCount = invalidRows.length;
    let createdOrdersCount = 0;

    for (const errRow of invalidRows) {
      await this.prisma.orderImportError.create({
        data: {
          importId: importRecord.id,
          rowNumber: errRow.rowNumber,
          rawRowData: errRow as any,
          errorCode: 'VALIDATION_ERROR',
          errorReason: errRow.errors.join(' | ') || 'Row belonged to an order with validation errors',
        },
      });
    }

    const validGroups = new Map<string, ParsedOrderRow[]>();
    for (const r of rows.filter((row) => row.isValid)) {
      const list = validGroups.get(r.groupKey) || [];
      list.push(r);
      validGroups.set(r.groupKey, list);
    }

    for (const groupRows of validGroups.values()) {
      const head = groupRows[0];
      try {
        const nameParts = (head.customerName || 'Customer').trim().split(/\s+/);
        const firstName = nameParts[0] || 'Customer';
        const lastName = nameParts.slice(1).join(' ') || 'Buyer';

        await this.ordersService.create(
          {
            customerId: head.resolvedCustomerId,
            newCustomer: head.resolvedCustomerId
              ? undefined
              : {
                  firstName,
                  lastName,
                  mobile: head.customerIdentifier.replace(/\D/g, '').slice(-10),
                  email: head.customerEmail,
                  address: head.addressLine1
                    ? {
                        addressLine1: head.addressLine1,
                        stateId: head.resolvedStateId,
                        cityId: head.resolvedCityId,
                        postalCode: head.postalCode,
                      }
                    : undefined,
                },
            orderSpecificAddress:
              head.resolvedCustomerId && head.addressLine1
                ? {
                    addressLine1: head.addressLine1,
                    stateId: head.resolvedStateId,
                    cityId: head.resolvedCityId,
                    postalCode: head.postalCode,
                  }
                : undefined,
            channelCode: head.channelCode,
            orderType: head.orderType,
            initialStatus: head.orderStatus,
            paymentMethod: head.paymentMethod,
            externalOrderId: head.externalOrderId,
            orderDate: head.orderDate ? new Date(head.orderDate).toISOString() : undefined,
            importBatchId: importRecord.id,
            orderDiscount: head.orderDiscount || 0,
            shippingCost: head.shippingCost || 0,
            advancePaid: head.advancePaid || 0,
            internalNotes: head.notes || `Bulk imported via ${fileName}`,
            items: groupRows.map((row) => ({
              variantId: row.resolvedVariantId!,
              quantity: row.quantity,
              unitPrice: row.unitPrice,
              discount: row.lineDiscount || 0,
            })),
          },
          userId,
        );

        successRowCount += groupRows.length;
        createdOrdersCount += 1;
      } catch (err: any) {
        failedRowCount += groupRows.length;
        const msg = err?.message || 'Order creation failed during import';
        for (const row of groupRows) {
          await this.prisma.orderImportError.create({
            data: {
              importId: importRecord.id,
              rowNumber: row.rowNumber,
              rawRowData: row as any,
              errorCode: 'IMPORT_FAILED',
              errorReason: msg,
            },
          });
        }
      }
    }

    const finalStatus =
      failedRowCount === 0
        ? ImportStatus.COMPLETED
        : successRowCount > 0
          ? ImportStatus.PARTIALLY_FAILED
          : ImportStatus.FAILED;

    await this.prisma.orderImport.update({
      where: { id: importRecord.id },
      data: {
        status: finalStatus,
        successRecords: successRowCount,
        failedRecords: failedRowCount,
        completedAt: new Date(),
      },
    });

    await this.auditLogsService.log({
      userId,
      action: 'BULK_IMPORT_ORDERS',
      module: 'ORDERS',
      recordId: importRecord.id,
      newValues: {
        fileName,
        totalRows: rows.length,
        successRows: successRowCount,
        failedRows: failedRowCount,
        createdOrders: createdOrdersCount,
      },
    });

    return {
      importId: importRecord.id,
      status: finalStatus,
      totalRecords: rows.length,
      successRecords: successRowCount,
      failedRecords: failedRowCount,
      createdOrdersCount,
    };
  }

  async getHistory(page = 1, limit = 10) {
    const skip = (Math.max(1, page) - 1) * limit;
    const [total, data] = await Promise.all([
      this.prisma.orderImport.count(),
      this.prisma.orderImport.findMany({
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          uploadedBy: {
            select: {
              username: true,
              employee: { select: { firstName: true, lastName: true } },
            },
          },
        },
      }),
    ]);

    return {
      data,
      pagination: { page, limit, total, totalPages: Math.ceil(total / limit) },
    };
  }

  async generateErrorReport(importId: string): Promise<Buffer> {
    const errors = await this.prisma.orderImportError.findMany({
      where: { importId },
      orderBy: { rowNumber: 'asc' },
    });

    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Order Import Errors');
    sheet.columns = [
      { header: 'Row Number', key: 'rowNumber', width: 14 },
      { header: 'Error Code', key: 'errorCode', width: 20 },
      { header: 'Error Reason', key: 'errorReason', width: 55 },
      { header: 'External Order ID', key: 'externalOrderId', width: 22 },
      { header: 'Channel', key: 'channelCode', width: 14 },
      { header: 'SKU', key: 'sku', width: 18 },
      { header: 'Customer Identifier', key: 'customerIdentifier', width: 22 },
    ];

    sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    sheet.getRow(1).fill = {
      type: 'pattern',
      pattern: 'solid',
      fgColor: { argb: 'FF991B1B' },
    };

    for (const err of errors) {
      const raw = (err.rawRowData || {}) as Record<string, any>;
      sheet.addRow({
        rowNumber: err.rowNumber,
        errorCode: err.errorCode,
        errorReason: err.errorReason,
        externalOrderId: raw.externalOrderId || '',
        channelCode: raw.channelCode || '',
        sku: raw.sku || '',
        customerIdentifier: raw.customerIdentifier || '',
      });
    }

    return Buffer.from(await workbook.xlsx.writeBuffer());
  }
}
