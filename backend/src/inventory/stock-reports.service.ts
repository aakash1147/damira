import { Injectable } from '@nestjs/common';
import { Prisma, StockBatchStatus } from '@prisma/client';
import * as ExcelJS from 'exceljs';
import { PrismaService } from '../database/prisma.service';
import { StockReportQueryDto } from './dto/inventory.dto';
import { computeDirectUnitCost } from './inventory.service';

export type StockReportType =
  | 'CURRENT_STOCK'
  | 'SKU_WISE'
  | 'PRODUCT_WISE'
  | 'LOW_STOCK'
  | 'OUT_OF_STOCK'
  | 'MOVEMENT'
  | 'VALUATION'
  | 'DAMAGED'
  | 'EXPIRY'
  | 'STOCK_COUNT_VARIANCE'
  | 'WAREHOUSE_STOCK';

@Injectable()
export class StockReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async generateReport(reportType: StockReportType, query: StockReportQueryDto) {
    switch (reportType) {
      case 'PRODUCT_WISE':
        return this.productWiseReport(query);
      case 'MOVEMENT':
        return this.movementReport(query);
      case 'EXPIRY':
        return this.expiryReport(query);
      case 'STOCK_COUNT_VARIANCE':
        return this.stockCountVarianceReport(query);
      case 'WAREHOUSE_STOCK':
        return this.warehouseStockReport(query);
      case 'LOW_STOCK':
      case 'OUT_OF_STOCK':
      case 'VALUATION':
      case 'DAMAGED':
      case 'SKU_WISE':
      case 'CURRENT_STOCK':
      default:
        return this.skuBalanceReport(reportType, query);
    }
  }

  async exportReport(
    reportType: StockReportType,
    format: 'csv' | 'excel',
    query: StockReportQueryDto,
  ): Promise<Buffer | string> {
    const report = await this.generateReport(reportType, query);
    if (format === 'csv') {
      const escape = (val: unknown) => `"${String(val ?? '').replaceAll('"', '""')}"`;
      const headers = report.columns.map((c) => c.label);
      const keys = report.columns.map((c) => c.key);
      return [
        headers.map(escape).join(','),
        ...report.rows.map((r) => keys.map((k) => escape((r as Record<string, unknown>)[k])).join(',')),
      ].join('\r\n');
    }

    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'DAMIRA by Gupta';
    const sheet = workbook.addWorksheet(report.title.slice(0, 31));
    sheet.columns = report.columns.map((c) => ({ header: c.label, key: c.key, width: 20 }));
    sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
    sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF5B21B6' } };
    report.rows.forEach((row) => sheet.addRow(row));
    return Buffer.from(await workbook.xlsx.writeBuffer());
  }

  private async skuBalanceReport(reportType: StockReportType, query: StockReportQueryDto) {
    const where: Prisma.ProductVariantWhereInput = {
      isActive: true,
      product: {
        isArchived: false,
        ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      },
    };
    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { sku: { contains: term } },
        { name: { contains: term } },
        { product: { name: { contains: term } } },
      ];
    }

    const variants = await this.prisma.productVariant.findMany({
      where,
      include: {
        product: { select: { id: true, name: true, category: { select: { name: true } } } },
        inventory: true,
        warehouseBalances: query.warehouseId ? { where: { warehouseId: query.warehouseId } } : false,
      },
      orderBy: [{ product: { name: 'asc' } }, { sku: 'asc' }],
    });

    const rows = variants
      .map((v) => {
        const wb = query.warehouseId && Array.isArray(v.warehouseBalances) ? v.warehouseBalances[0] : null;
        const onHand = query.warehouseId ? (wb?.onHandQuantity ?? 0) : (v.inventory?.onHandStock ?? 0);
        const reserved = query.warehouseId ? (wb?.reservedQuantity ?? 0) : (v.inventory?.reservedStock ?? 0);
        const available = query.warehouseId ? (wb?.availableQuantity ?? 0) : (v.inventory?.availableStock ?? 0);
        const damaged = query.warehouseId ? (wb?.damagedQuantity ?? 0) : (v.inventory?.damagedStock ?? 0);
        const expired = query.warehouseId ? (wb?.expiredQuantity ?? 0) : (v.inventory?.expiredStock ?? 0);
        const reorder = v.inventory?.reorderLevel ?? v.reorderLevel ?? 0;
        const unitCost = Math.round(computeDirectUnitCost(v) * 100) / 100;
        const totalValue = Math.round(onHand * unitCost * 100) / 100;
        const retailValue = Math.round(onHand * (v.sellingPrice || 0) * 100) / 100;
        const status =
          available <= 0 ? 'OUT_OF_STOCK' : available <= reorder ? 'LOW_STOCK' : 'IN_STOCK';

        return {
          sku: v.sku,
          productName: v.product.name,
          category: v.product.category.name,
          variantName: v.name,
          onHandStock: onHand,
          reservedStock: reserved,
          availableStock: available,
          damagedStock: damaged,
          expiredStock: expired,
          reorderLevel: reorder,
          unitCost,
          totalValue,
          sellingPrice: v.sellingPrice,
          retailValue,
          status,
        };
      })
      .filter((r) => {
        if (reportType === 'LOW_STOCK') return r.availableStock > 0 && r.availableStock <= r.reorderLevel;
        if (reportType === 'OUT_OF_STOCK') return r.availableStock <= 0;
        if (reportType === 'DAMAGED') return r.damagedStock > 0;
        return true;
      });

    return {
      reportType,
      title:
        reportType === 'LOW_STOCK'
          ? 'Low Stock Report'
          : reportType === 'OUT_OF_STOCK'
            ? 'Out of Stock Report'
            : reportType === 'VALUATION'
              ? 'Stock Valuation Report'
              : reportType === 'DAMAGED'
                ? 'Damaged Stock Report'
                : 'Current SKU Stock Report',
      valuationBasis:
        'Total Direct Unit Cost (Purchase + Manufacturing + Packaging + Label + Other Direct Costs)',
      summary: {
        totalSkus: rows.length,
        totalOnHand: rows.reduce((s, r) => s + r.onHandStock, 0),
        totalAvailable: rows.reduce((s, r) => s + r.availableStock, 0),
        totalDamaged: rows.reduce((s, r) => s + r.damagedStock, 0),
        totalCostValue: Math.round(rows.reduce((s, r) => s + r.totalValue, 0) * 100) / 100,
        totalRetailValue: Math.round(rows.reduce((s, r) => s + r.retailValue, 0) * 100) / 100,
      },
      columns: [
        { key: 'sku', label: 'SKU' },
        { key: 'productName', label: 'Product' },
        { key: 'variantName', label: 'Variant' },
        { key: 'category', label: 'Category' },
        { key: 'onHandStock', label: 'On Hand' },
        { key: 'reservedStock', label: 'Reserved' },
        { key: 'availableStock', label: 'Available' },
        { key: 'damagedStock', label: 'Damaged' },
        { key: 'reorderLevel', label: 'Reorder Level' },
        { key: 'unitCost', label: 'Unit Cost (INR)' },
        { key: 'totalValue', label: 'Stock Value (INR)' },
        { key: 'status', label: 'Status' },
      ],
      rows,
    };
  }

  private async productWiseReport(query: StockReportQueryDto) {
    const products = await this.prisma.product.findMany({
      where: {
        isArchived: false,
        ...(query.categoryId ? { categoryId: query.categoryId } : {}),
        ...(query.search?.trim() ? { name: { contains: query.search.trim() } } : {}),
      },
      include: {
        category: { select: { name: true } },
        variants: {
          where: { isActive: true },
          include: { inventory: true },
        },
      },
      orderBy: { name: 'asc' },
    });

    const rows = products.map((p) => {
      let onHand = 0;
      let reserved = 0;
      let available = 0;
      let damaged = 0;
      let stockValue = 0;
      for (const v of p.variants) {
        const oh = v.inventory?.onHandStock ?? 0;
        onHand += oh;
        reserved += v.inventory?.reservedStock ?? 0;
        available += v.inventory?.availableStock ?? 0;
        damaged += v.inventory?.damagedStock ?? 0;
        stockValue += oh * computeDirectUnitCost(v);
      }
      return {
        productCode: p.productCode || p.sku,
        productName: p.name,
        category: p.category.name,
        skuCount: p.variants.length,
        onHandStock: onHand,
        reservedStock: reserved,
        availableStock: available,
        damagedStock: damaged,
        stockValue: Math.round(stockValue * 100) / 100,
      };
    });

    return {
      reportType: 'PRODUCT_WISE',
      title: 'Product-Wise Stock Report',
      summary: {
        totalProducts: rows.length,
        totalOnHand: rows.reduce((s, r) => s + r.onHandStock, 0),
        totalValue: Math.round(rows.reduce((s, r) => s + r.stockValue, 0) * 100) / 100,
      },
      columns: [
        { key: 'productCode', label: 'Product Code' },
        { key: 'productName', label: 'Product Name' },
        { key: 'category', label: 'Category' },
        { key: 'skuCount', label: 'Active SKUs' },
        { key: 'onHandStock', label: 'On Hand' },
        { key: 'reservedStock', label: 'Reserved' },
        { key: 'availableStock', label: 'Available' },
        { key: 'damagedStock', label: 'Damaged' },
        { key: 'stockValue', label: 'Stock Value (INR)' },
      ],
      rows,
    };
  }

  private async movementReport(query: StockReportQueryDto) {
    const where: Prisma.InventoryMovementWhereInput = {};
    if (query.warehouseId) where.warehouseId = query.warehouseId;
    if (query.startDate || query.endDate) {
      where.createdAt = {};
      if (query.startDate) where.createdAt.gte = new Date(query.startDate);
      if (query.endDate) {
        const end = new Date(query.endDate);
        end.setHours(23, 59, 59, 999);
        where.createdAt.lte = end;
      }
    }
    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { referenceNumber: { contains: term } },
        { variant: { sku: { contains: term } } },
        { variant: { product: { name: { contains: term } } } },
      ];
    }

    const movements = await this.prisma.inventoryMovement.findMany({
      where,
      take: 1000,
      orderBy: { createdAt: 'desc' },
      include: {
        variant: { select: { sku: true, name: true, product: { select: { name: true } } } },
        warehouse: { select: { code: true, name: true } },
        createdBy: { select: { username: true } },
      },
    });

    const rows = movements.map((m) => ({
      date: m.createdAt.toISOString(),
      referenceNumber: m.referenceNumber || m.referenceId || '—',
      sku: m.variant.sku,
      productName: m.variant.product.name,
      variantName: m.variant.name,
      warehouse: m.warehouse?.name || 'Main',
      movementType: m.movementType,
      previousQuantity: m.previousQuantity,
      quantityChange: m.quantity,
      newQuantity: m.newQuantity,
      reason: m.reason || '',
      user: m.createdBy?.username || 'System',
    }));

    return {
      reportType: 'MOVEMENT',
      title: 'Stock Movement Report',
      summary: { totalMovements: rows.length },
      columns: [
        { key: 'date', label: 'Date' },
        { key: 'referenceNumber', label: 'Reference' },
        { key: 'sku', label: 'SKU' },
        { key: 'productName', label: 'Product' },
        { key: 'warehouse', label: 'Warehouse' },
        { key: 'movementType', label: 'Type' },
        { key: 'previousQuantity', label: 'Previous' },
        { key: 'quantityChange', label: 'Change' },
        { key: 'newQuantity', label: 'New Stock' },
        { key: 'reason', label: 'Reason' },
        { key: 'user', label: 'User' },
      ],
      rows,
    };
  }

  private async expiryReport(query: StockReportQueryDto) {
    const batches = await this.prisma.stockBatch.findMany({
      where: {
        ...(query.warehouseId ? { warehouseId: query.warehouseId } : {}),
        onHandQuantity: { gt: 0 },
      },
      include: {
        warehouse: { select: { name: true } },
        variant: { select: { sku: true, name: true, product: { select: { name: true } } } },
      },
      orderBy: [{ expiryDate: 'asc' }],
    });

    const now = Date.now();
    const rows = batches.map((b) => {
      const daysLeft = b.expiryDate
        ? Math.ceil((b.expiryDate.getTime() - now) / 86400000)
        : null;
      const alertStatus =
        b.status === StockBatchStatus.EXPIRED || (daysLeft !== null && daysLeft < 0)
          ? 'EXPIRED'
          : daysLeft !== null && daysLeft <= 30
            ? 'EXPIRING_30_DAYS'
            : daysLeft !== null && daysLeft <= 60
              ? 'EXPIRING_60_DAYS'
              : daysLeft !== null && daysLeft <= 90
                ? 'EXPIRING_90_DAYS'
                : 'OK';

      return {
        batchNumber: b.batchNumber,
        sku: b.variant.sku,
        productName: b.variant.product.name,
        variantName: b.variant.name,
        warehouse: b.warehouse.name,
        onHandQuantity: b.onHandQuantity,
        manufacturingDate: b.manufacturingDate ? b.manufacturingDate.toISOString().slice(0, 10) : '—',
        expiryDate: b.expiryDate ? b.expiryDate.toISOString().slice(0, 10) : '—',
        daysRemaining: daysLeft ?? '—',
        alertStatus,
      };
    });

    return {
      reportType: 'EXPIRY',
      title: 'Batch & Expiry Report',
      summary: { totalBatches: rows.length },
      columns: [
        { key: 'batchNumber', label: 'Batch #' },
        { key: 'sku', label: 'SKU' },
        { key: 'productName', label: 'Product' },
        { key: 'variantName', label: 'Variant' },
        { key: 'warehouse', label: 'Warehouse' },
        { key: 'onHandQuantity', label: 'Quantity' },
        { key: 'manufacturingDate', label: 'Mfg Date' },
        { key: 'expiryDate', label: 'Expiry Date' },
        { key: 'daysRemaining', label: 'Days Left' },
        { key: 'alertStatus', label: 'Alert' },
      ],
      rows,
    };
  }

  private async stockCountVarianceReport(query: StockReportQueryDto) {
    const items = await this.prisma.stockCountItem.findMany({
      where: {
        variance: { not: 0 },
        stockCount: {
          ...(query.warehouseId ? { warehouseId: query.warehouseId } : {}),
        },
      },
      include: {
        stockCount: {
          select: {
            countNumber: true,
            title: true,
            status: true,
            countDate: true,
            warehouse: { select: { name: true } },
          },
        },
        variant: { select: { sku: true, name: true, product: { select: { name: true } } } },
      },
      orderBy: [{ stockCount: { countDate: 'desc' } }],
    });

    const rows = items.map((i) => ({
      countNumber: i.stockCount.countNumber,
      title: i.stockCount.title,
      countDate: i.stockCount.countDate.toISOString().slice(0, 10),
      warehouse: i.stockCount.warehouse.name,
      sku: i.variant.sku,
      productName: i.variant.product.name,
      variantName: i.variant.name,
      systemStock: i.systemStock,
      countedStock: i.countedStock ?? 0,
      variance: i.variance,
      status: i.stockCount.status,
    }));

    return {
      reportType: 'STOCK_COUNT_VARIANCE',
      title: 'Physical Stock Count Variance Report',
      summary: { totalVarianceRows: rows.length },
      columns: [
        { key: 'countNumber', label: 'Count #' },
        { key: 'title', label: 'Session' },
        { key: 'countDate', label: 'Date' },
        { key: 'warehouse', label: 'Warehouse' },
        { key: 'sku', label: 'SKU' },
        { key: 'productName', label: 'Product' },
        { key: 'systemStock', label: 'System Stock' },
        { key: 'countedStock', label: 'Counted Stock' },
        { key: 'variance', label: 'Variance' },
        { key: 'status', label: 'Status' },
      ],
      rows,
    };
  }

  private async warehouseStockReport(query: StockReportQueryDto) {
    const balances = await this.prisma.warehouseStockBalance.findMany({
      where: {
        ...(query.warehouseId ? { warehouseId: query.warehouseId } : {}),
        variant: { product: { isArchived: false } },
      },
      include: {
        warehouse: { select: { code: true, name: true } },
        variant: {
          select: {
            sku: true,
            name: true,
            costPrice: true,
            manufacturingCost: true,
            packagingCost: true,
            labelCost: true,
            otherCosts: true,
            product: { select: { name: true } },
          },
        },
      },
      orderBy: [{ warehouse: { name: 'asc' } }, { variant: { sku: 'asc' } }],
    });

    const rows = balances.map((b) => {
      const value = Math.round(b.onHandQuantity * computeDirectUnitCost(b.variant) * 100) / 100;
      return {
        warehouseCode: b.warehouse.code,
        warehouseName: b.warehouse.name,
        sku: b.variant.sku,
        productName: b.variant.product.name,
        variantName: b.variant.name,
        onHandQuantity: b.onHandQuantity,
        reservedQuantity: b.reservedQuantity,
        availableQuantity: b.availableQuantity,
        damagedQuantity: b.damagedQuantity,
        expiredQuantity: b.expiredQuantity,
        stockValue: value,
      };
    });

    return {
      reportType: 'WAREHOUSE_STOCK',
      title: 'Warehouse Stock Report',
      summary: {
        totalRows: rows.length,
        totalOnHand: rows.reduce((s, r) => s + r.onHandQuantity, 0),
        totalValue: Math.round(rows.reduce((s, r) => s + r.stockValue, 0) * 100) / 100,
      },
      columns: [
        { key: 'warehouseCode', label: 'Wh Code' },
        { key: 'warehouseName', label: 'Warehouse' },
        { key: 'sku', label: 'SKU' },
        { key: 'productName', label: 'Product' },
        { key: 'variantName', label: 'Variant' },
        { key: 'onHandQuantity', label: 'On Hand' },
        { key: 'reservedQuantity', label: 'Reserved' },
        { key: 'availableQuantity', label: 'Available' },
        { key: 'damagedQuantity', label: 'Damaged' },
        { key: 'stockValue', label: 'Value (INR)' },
      ],
      rows,
    };
  }
}
