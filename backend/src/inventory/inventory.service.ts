import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  InventoryMovementType,
  Prisma,
  StockAdjustmentMode,
  StockBatchStatus,
  StockEntryStatus,
  StockEntryType,
  StockReservationStatus,
} from '@prisma/client';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { createPaginatedResponse } from '../common/pagination/pagination.dto';
import { PrismaService } from '../database/prisma.service';
import {
  CreateStockEntryDto,
  CreateWarehouseDto,
  InventoryQueryDto,
  StockAdjustmentDto,
  StockEntryItemDto,
  StockMovementQueryDto,
  UpdateStockEntryDto,
  UpdateWarehouseDto,
  WarehouseTransferDto,
} from './dto/inventory.dto';

export interface VariantCostBreakdown {
  costPrice?: number | null;
  manufacturingCost?: number | null;
  packagingCost?: number | null;
  labelCost?: number | null;
  otherCosts?: number | null;
}

export function computeDirectUnitCost(variant: VariantCostBreakdown): number {
  return (
    Number(variant.costPrice || 0) +
    Number(variant.manufacturingCost || 0) +
    Number(variant.packagingCost || 0) +
    Number(variant.labelCost || 0) +
    Number(variant.otherCosts || 0)
  );
}

const VALUATION_BASIS =
  'Total Direct Unit Cost (Purchase + Manufacturing + Packaging + Label + Other Direct Costs)';

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  // =========================================================================
  // 1. OVERVIEW DASHBOARD & STOCK LISTING
  // =========================================================================

  async getOverview(warehouseId?: string) {
    const resolvedWarehouse = warehouseId
      ? await this.ensureWarehouseExists(warehouseId)
      : null;

    const [
      totalProducts,
      variants,
      expiredBatchesCount,
      expiring30Count,
    ] = await Promise.all([
      this.prisma.product.count({ where: { isArchived: false } }),
      this.prisma.productVariant.findMany({
        where: { isActive: true, product: { isArchived: false, isActive: true } },
        include: {
          product: { select: { id: true, name: true, batchTrackingEnabled: true } },
          inventory: true,
          warehouseBalances: resolvedWarehouse
            ? { where: { warehouseId: resolvedWarehouse.id } }
            : false,
        },
      }),
      this.prisma.stockBatch.count({
        where: {
          ...(resolvedWarehouse ? { warehouseId: resolvedWarehouse.id } : {}),
          onHandQuantity: { gt: 0 },
          OR: [
            { status: StockBatchStatus.EXPIRED },
            { expiryDate: { lt: new Date() } },
          ],
        },
      }),
      this.prisma.stockBatch.count({
        where: {
          ...(resolvedWarehouse ? { warehouseId: resolvedWarehouse.id } : {}),
          onHandQuantity: { gt: 0 },
          status: StockBatchStatus.ACTIVE,
          expiryDate: {
            gte: new Date(),
            lte: new Date(Date.now() + 30 * 86400000),
          },
        },
      }),
    ]);

    let totalOnHandUnits = 0;
    let totalReservedUnits = 0;
    let totalAvailableUnits = 0;
    let totalDamagedUnits = 0;
    let totalExpiredUnits = 0;
    let lowStockSkus = 0;
    let outOfStockSkus = 0;
    let totalInventoryValue = 0;

    for (const v of variants) {
      const wb = resolvedWarehouse && Array.isArray(v.warehouseBalances) ? v.warehouseBalances[0] : null;
      const onHand = resolvedWarehouse ? (wb?.onHandQuantity ?? 0) : (v.inventory?.onHandStock ?? 0);
      const reserved = resolvedWarehouse ? (wb?.reservedQuantity ?? 0) : (v.inventory?.reservedStock ?? 0);
      const available = resolvedWarehouse ? (wb?.availableQuantity ?? 0) : (v.inventory?.availableStock ?? 0);
      const damaged = resolvedWarehouse ? (wb?.damagedQuantity ?? 0) : (v.inventory?.damagedStock ?? 0);
      const expired = resolvedWarehouse ? (wb?.expiredQuantity ?? 0) : (v.inventory?.expiredStock ?? 0);
      const reorder = resolvedWarehouse
        ? (wb?.reorderLevel ?? v.reorderLevel ?? 0)
        : (v.inventory?.reorderLevel ?? v.reorderLevel ?? 0);
      const tracked = v.inventory?.stockTrackingEnabled ?? v.stockTrackingEnabled ?? true;

      totalOnHandUnits += onHand;
      totalReservedUnits += reserved;
      totalAvailableUnits += available;
      totalDamagedUnits += damaged;
      totalExpiredUnits += expired;

      if (tracked) {
        if (available <= 0) {
          outOfStockSkus += 1;
        } else if (available <= reorder) {
          lowStockSkus += 1;
        }
      }

      const unitCost = computeDirectUnitCost(v);
      totalInventoryValue += onHand * unitCost;
    }

    return {
      totalProducts,
      totalActiveSkus: variants.length,
      totalOnHandUnits,
      reservedStock: totalReservedUnits,
      availableStock: totalAvailableUnits,
      lowStockSkus,
      outOfStockSkus,
      damagedStock: totalDamagedUnits,
      expiredStock: totalExpiredUnits,
      expiredBatchesCount,
      expiring30DaysBatchesCount: expiring30Count,
      totalInventoryValue: Math.round(totalInventoryValue * 100) / 100,
      valuationBasis: VALUATION_BASIS,
      warehouse: resolvedWarehouse
        ? { id: resolvedWarehouse.id, code: resolvedWarehouse.code, name: resolvedWarehouse.name }
        : null,
    };
  }

  async findStockList(query: InventoryQueryDto) {
    const resolvedWarehouse = query.warehouseId
      ? await this.ensureWarehouseExists(query.warehouseId)
      : null;

    const where: Prisma.ProductVariantWhereInput = {
      product: {
        isArchived: false,
        ...(query.includeInactive ? {} : { isActive: true }),
        ...(query.categoryId ? { categoryId: query.categoryId } : {}),
      },
      ...(query.includeInactive ? {} : { isActive: true }),
    };

    const search = query.search?.trim();
    if (search) {
      where.OR = [
        { sku: { contains: search } },
        { barcode: { contains: search } },
        { name: { contains: search } },
        { product: { name: { contains: search } } },
        { product: { productCode: { contains: search } } },
      ];
    }

    const variants = await this.prisma.productVariant.findMany({
      where,
      include: {
        product: {
          select: {
            id: true,
            name: true,
            productCode: true,
            brand: true,
            isActive: true,
            batchTrackingEnabled: true,
            expiryDateTracking: true,
            category: { select: { id: true, name: true } },
          },
        },
        inventory: true,
        warehouseBalances: resolvedWarehouse
          ? { where: { warehouseId: resolvedWarehouse.id } }
          : { include: { warehouse: { select: { id: true, code: true, name: true } } } },
      },
    });

    const mapped = variants.map((v) => {
      const wb = resolvedWarehouse
        ? v.warehouseBalances.find((b) => b.warehouseId === resolvedWarehouse.id)
        : null;
      const onHandStock = resolvedWarehouse ? (wb?.onHandQuantity ?? 0) : (v.inventory?.onHandStock ?? 0);
      const reservedStock = resolvedWarehouse ? (wb?.reservedQuantity ?? 0) : (v.inventory?.reservedStock ?? 0);
      const availableStock = resolvedWarehouse ? (wb?.availableQuantity ?? 0) : (v.inventory?.availableStock ?? 0);
      const damagedStock = resolvedWarehouse ? (wb?.damagedQuantity ?? 0) : (v.inventory?.damagedStock ?? 0);
      const expiredStock = resolvedWarehouse ? (wb?.expiredQuantity ?? 0) : (v.inventory?.expiredStock ?? 0);
      const reorderLevel = resolvedWarehouse
        ? (wb?.reorderLevel ?? v.reorderLevel ?? 0)
        : (v.inventory?.reorderLevel ?? v.reorderLevel ?? 0);
      const stockTrackingEnabled = v.inventory?.stockTrackingEnabled ?? v.stockTrackingEnabled ?? true;
      const unitCost = computeDirectUnitCost(v);

      let stockStatus: 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK' | 'UNTRACKED' = 'IN_STOCK';
      if (!stockTrackingEnabled) {
        stockStatus = 'UNTRACKED';
      } else if (availableStock <= 0) {
        stockStatus = 'OUT_OF_STOCK';
      } else if (availableStock <= reorderLevel) {
        stockStatus = 'LOW_STOCK';
      }

      return {
        variantId: v.id,
        productId: v.product.id,
        productName: v.product.name,
        productCode: v.product.productCode,
        category: v.product.category,
        variantName: v.name,
        sku: v.sku,
        barcode: v.barcode,
        netQuantity: v.netQuantity,
        quantityUnit: v.quantityUnit,
        onHandStock,
        reservedStock,
        availableStock,
        damagedStock,
        expiredStock,
        reorderLevel,
        stockTrackingEnabled,
        batchTrackingEnabled: v.product.batchTrackingEnabled,
        expiryDateTracking: v.product.expiryDateTracking,
        warehouseLocation: v.inventory?.warehouseLocation || v.warehouseLocation || null,
        unitCost: Math.round(unitCost * 100) / 100,
        stockValue: Math.round(onHandStock * unitCost * 100) / 100,
        sellingPrice: v.sellingPrice,
        stockStatus,
        isActive: v.isActive && v.product.isActive,
        updatedAt: v.inventory?.updatedAt ?? v.updatedAt,
      };
    });

    const filtered = mapped.filter((row) => {
      if (!query.stockStatus || query.stockStatus === 'ALL') return true;
      if (query.stockStatus === 'ZERO_STOCK') return row.onHandStock === 0;
      return row.stockStatus === query.stockStatus;
    });

    const dir = query.sortOrder === 'desc' ? -1 : 1;
    filtered.sort((a, b) => {
      switch (query.sortBy) {
        case 'sku':
          return a.sku.localeCompare(b.sku) * dir;
        case 'onHandStock':
          return (a.onHandStock - b.onHandStock) * dir;
        case 'availableStock':
          return (a.availableStock - b.availableStock) * dir;
        case 'reorderLevel':
          return (a.reorderLevel - b.reorderLevel) * dir;
        case 'updatedAt':
          return (new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime()) * dir;
        case 'productName':
        default:
          return (
            (a.productName.localeCompare(b.productName) ||
              a.variantName.localeCompare(b.variantName)) * dir
          );
      }
    });

    const total = filtered.length;
    const start = (query.page - 1) * query.limit;
    const paged = filtered.slice(start, start + query.limit);

    return createPaginatedResponse(paged, total, query.page, query.limit);
  }

  async getSkuInventoryDetail(variantId: string, warehouseId?: string) {
    const variant = await this.prisma.productVariant.findUnique({
      where: { id: variantId },
      include: {
        product: {
          select: {
            id: true,
            name: true,
            productCode: true,
            batchTrackingEnabled: true,
            expiryDateTracking: true,
            category: { select: { id: true, name: true } },
          },
        },
        inventory: true,
        warehouseBalances: {
          include: { warehouse: { select: { id: true, code: true, name: true, isDefault: true } } },
        },
        batches: {
          where: { onHandQuantity: { gt: 0 } },
          orderBy: [{ expiryDate: 'asc' }, { createdAt: 'asc' }],
          include: { warehouse: { select: { id: true, code: true, name: true } } },
        },
        movements: {
          orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
          take: 50,
          include: {
            warehouse: { select: { id: true, code: true, name: true } },
            batch: { select: { id: true, batchNumber: true, expiryDate: true } },
            createdBy: {
              select: {
                id: true,
                username: true,
                employee: { select: { firstName: true, lastName: true } },
              },
            },
          },
        },
      },
    });
    if (!variant) throw new NotFoundException('Product variant SKU not found.');

    const resolvedWarehouse = warehouseId ? await this.ensureWarehouseExists(warehouseId) : null;
    const wb = resolvedWarehouse
      ? variant.warehouseBalances.find((b) => b.warehouseId === resolvedWarehouse.id)
      : null;

    return {
      variantId: variant.id,
      productId: variant.product.id,
      productName: variant.product.name,
      variantName: variant.name,
      sku: variant.sku,
      barcode: variant.barcode,
      category: variant.product.category,
      batchTrackingEnabled: variant.product.batchTrackingEnabled,
      expiryDateTracking: variant.product.expiryDateTracking,
      onHandStock: resolvedWarehouse ? (wb?.onHandQuantity ?? 0) : (variant.inventory?.onHandStock ?? 0),
      reservedStock: resolvedWarehouse ? (wb?.reservedQuantity ?? 0) : (variant.inventory?.reservedStock ?? 0),
      availableStock: resolvedWarehouse ? (wb?.availableQuantity ?? 0) : (variant.inventory?.availableStock ?? 0),
      damagedStock: resolvedWarehouse ? (wb?.damagedQuantity ?? 0) : (variant.inventory?.damagedStock ?? 0),
      expiredStock: resolvedWarehouse ? (wb?.expiredQuantity ?? 0) : (variant.inventory?.expiredStock ?? 0),
      reorderLevel: variant.inventory?.reorderLevel ?? variant.reorderLevel,
      unitCost: computeDirectUnitCost(variant),
      warehouseBalances: variant.warehouseBalances,
      batches: variant.batches,
      recentMovements: variant.movements,
    };
  }

  // =========================================================================
  // 2. STOCK ENTRIES (BULK STOCK ENTRY, DRAFT, POST, REVERSE)
  // =========================================================================

  async listStockEntries(params: {
    page?: number;
    limit?: number;
    status?: StockEntryStatus;
    entryType?: StockEntryType;
    warehouseId?: string;
    search?: string;
  }) {
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(params.limit) || 20));
    const where: Prisma.StockEntryWhereInput = {};

    if (params.status) where.status = params.status;
    if (params.entryType) where.entryType = params.entryType;
    if (params.warehouseId) where.warehouseId = params.warehouseId;
    if (params.search?.trim()) {
      const term = params.search.trim();
      where.OR = [
        { referenceNumber: { contains: term } },
        { supplierName: { contains: term } },
        { externalReference: { contains: term } },
        { notes: { contains: term } },
      ];
    }

    const [rows, total] = await Promise.all([
      this.prisma.stockEntry.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: [{ createdAt: 'desc' }],
        include: {
          warehouse: { select: { id: true, code: true, name: true } },
          targetWarehouse: { select: { id: true, code: true, name: true } },
          createdBy: { select: { id: true, username: true, employee: { select: { firstName: true, lastName: true } } } },
          postedBy: { select: { id: true, username: true, employee: { select: { firstName: true, lastName: true } } } },
          reversedBy: { select: { id: true, username: true, employee: { select: { firstName: true, lastName: true } } } },
          _count: { select: { items: true } },
        },
      }),
      this.prisma.stockEntry.count({ where }),
    ]);

    return createPaginatedResponse(rows, total, page, limit);
  }

  async getStockEntry(id: string) {
    const entry = await this.prisma.stockEntry.findUnique({
      where: { id },
      include: {
        warehouse: true,
        targetWarehouse: true,
        createdBy: { select: { id: true, username: true, employee: { select: { firstName: true, lastName: true } } } },
        postedBy: { select: { id: true, username: true, employee: { select: { firstName: true, lastName: true } } } },
        reversedBy: { select: { id: true, username: true, employee: { select: { firstName: true, lastName: true } } } },
        items: {
          include: {
            variant: {
              select: {
                id: true,
                name: true,
                sku: true,
                product: { select: { id: true, name: true } },
              },
            },
            batch: true,
          },
        },
        movements: {
          orderBy: { createdAt: 'desc' },
          include: {
            variant: { select: { id: true, sku: true, name: true } },
          },
        },
      },
    });
    if (!entry) throw new NotFoundException('Stock entry not found.');
    return entry;
  }

  async createStockEntry(dto: CreateStockEntryDto, userId: string, canPost: boolean) {
    if (dto.postImmediately && !canPost) {
      throw new BadRequestException('Posting requires INVENTORY:POST_ENTRY permission.');
    }

    if (dto.idempotencyKey) {
      const existing = await this.prisma.stockEntry.findUnique({
        where: { idempotencyKey: dto.idempotencyKey },
      });
      if (existing) {
        return this.getStockEntry(existing.id);
      }
    }

    this.ensureUniqueVariantsInItems(dto.items);

    const entryId = await this.withDeadlockRetry(() =>
      this.prisma.$transaction(
        async (tx) => {
          const warehouseId = await this.resolveWarehouseId(dto.warehouseId, tx);
          if (dto.entryType === StockEntryType.WAREHOUSE_TRANSFER) {
            if (!dto.targetWarehouseId || dto.targetWarehouseId === warehouseId) {
              throw new BadRequestException('A valid destination warehouse different from source warehouse is required.');
            }
            await this.ensureWarehouseExists(dto.targetWarehouseId, tx);
          }

          if (dto.postImmediately) {
            const sortedIds = Array.from(new Set(dto.items.map((i) => i.variantId))).sort();
            for (const vId of sortedIds) {
              await this.lockGlobalAndWarehouseInventory(tx, vId, warehouseId);
            }
          }

          const referenceNumber = await this.generateReferenceNumber('SE', tx);

        // Compute preview quantities against current balances
        const preparedItems: Prisma.StockEntryItemCreateWithoutStockEntryInput[] = [];
        for (const item of dto.items) {
          const variant = await tx.productVariant.findUnique({
            where: { id: item.variantId },
            include: { product: true },
          });
          if (!variant) {
            throw new NotFoundException(`Product variant ${item.variantId} not found.`);
          }

          const wb = await this.ensureWarehouseBalance(tx, item.variantId, warehouseId, variant.reorderLevel);
          const mode = item.adjustmentMode || StockAdjustmentMode.SET_ACTUAL;
          const prevQty = wb.onHandQuantity;
          const { delta, newQty } = this.computeDelta(dto.entryType, mode, item.enteredQuantity, prevQty);

          preparedItems.push({
            variant: { connect: { id: item.variantId } },
            adjustmentMode: mode,
            enteredQuantity: item.enteredQuantity,
            previousQuantity: prevQty,
            quantityChange: delta,
            newQuantity: newQty,
            reason: item.reason || null,
            notes: item.notes || null,
            batchNumber: item.batchNumber || null,
            manufacturingDate: item.manufacturingDate ? new Date(item.manufacturingDate) : null,
            expiryDate: item.expiryDate ? new Date(item.expiryDate) : null,
            bestBeforeDate: item.bestBeforeDate ? new Date(item.bestBeforeDate) : null,
            unitCost: item.unitCost ?? computeDirectUnitCost(variant),
          });
        }

        const created = await tx.stockEntry.create({
          data: {
            referenceNumber,
            entryType: dto.entryType,
            status: StockEntryStatus.DRAFT,
            entryDate: dto.entryDate ? new Date(dto.entryDate) : new Date(),
            warehouseId,
            targetWarehouseId: dto.targetWarehouseId || null,
            supplierName: dto.supplierName || null,
            externalReference: dto.externalReference || null,
            notes: dto.notes || null,
            idempotencyKey: dto.idempotencyKey || null,
            createdById: userId,
            items: {
              create: preparedItems,
            },
          },
        });

        if (dto.postImmediately) {
          await this.executePostStockEntry(tx, created.id, userId);
        }

        return created.id;
        },
        { timeout: 20000 },
      ),
    );

    await this.auditLogsService.log({
      userId,
      action: dto.postImmediately ? 'CREATE_AND_POST_STOCK_ENTRY' : 'CREATE_STOCK_ENTRY_DRAFT',
      module: 'INVENTORY',
      recordId: entryId,
      newValues: { entryType: dto.entryType, itemCount: dto.items.length },
    });

    return this.getStockEntry(entryId);
  }

  async updateStockEntry(id: string, dto: UpdateStockEntryDto, userId: string) {
    const existing = await this.prisma.stockEntry.findUnique({ where: { id } });
    if (!existing) throw new NotFoundException('Stock entry not found.');
    if (existing.status !== StockEntryStatus.DRAFT) {
      throw new BadRequestException('Only DRAFT stock entries can be edited.');
    }

    if (dto.items) {
      this.ensureUniqueVariantsInItems(dto.items);
    }

    await this.prisma.$transaction(
      async (tx) => {
        const warehouseId = dto.warehouseId
          ? await this.resolveWarehouseId(dto.warehouseId, tx)
          : existing.warehouseId;
        const entryType = dto.entryType ?? existing.entryType;

        await tx.stockEntry.update({
          where: { id },
          data: {
            entryType,
            entryDate: dto.entryDate ? new Date(dto.entryDate) : undefined,
            warehouseId,
            supplierName: dto.supplierName,
            externalReference: dto.externalReference,
            notes: dto.notes,
          },
        });

        if (dto.items) {
          await tx.stockEntryItem.deleteMany({ where: { stockEntryId: id } });
          for (const item of dto.items) {
            const variant = await tx.productVariant.findUnique({ where: { id: item.variantId } });
            if (!variant) throw new NotFoundException(`Variant ${item.variantId} not found.`);
            const wb = await this.ensureWarehouseBalance(tx, item.variantId, warehouseId, variant.reorderLevel);
            const mode = item.adjustmentMode || StockAdjustmentMode.SET_ACTUAL;
            const prevQty = wb.onHandQuantity;
            const { delta, newQty } = this.computeDelta(entryType, mode, item.enteredQuantity, prevQty);

            await tx.stockEntryItem.create({
              data: {
                stockEntryId: id,
                variantId: item.variantId,
                adjustmentMode: mode,
                enteredQuantity: item.enteredQuantity,
                previousQuantity: prevQty,
                quantityChange: delta,
                newQuantity: newQty,
                reason: item.reason || null,
                notes: item.notes || null,
                batchNumber: item.batchNumber || null,
                manufacturingDate: item.manufacturingDate ? new Date(item.manufacturingDate) : null,
                expiryDate: item.expiryDate ? new Date(item.expiryDate) : null,
                bestBeforeDate: item.bestBeforeDate ? new Date(item.bestBeforeDate) : null,
                unitCost: item.unitCost ?? computeDirectUnitCost(variant),
              },
            });
          }
        }
      },
      { timeout: 20000 },
    );

    await this.auditLogsService.log({
      userId,
      action: 'UPDATE_STOCK_ENTRY_DRAFT',
      module: 'INVENTORY',
      recordId: id,
    });

    return this.getStockEntry(id);
  }

  async postStockEntry(id: string, userId: string) {
    await this.prisma.$transaction(
      async (tx) => {
        await this.executePostStockEntry(tx, id, userId);
      },
      { timeout: 20000 },
    );

    await this.auditLogsService.log({
      userId,
      action: 'POST_STOCK_ENTRY',
      module: 'INVENTORY',
      recordId: id,
    });

    return this.getStockEntry(id);
  }

  async reverseStockEntry(id: string, reason: string, userId: string) {
    if (!reason?.trim()) {
      throw new BadRequestException('A reversal reason is required.');
    }

    await this.prisma.$transaction(
      async (tx) => {
        // Lock the stock entry row
        await tx.$queryRaw`SELECT id FROM stock_entries WHERE id = ${id} FOR UPDATE`;
        const entry = await tx.stockEntry.findUnique({
          where: { id },
          include: {
            movements: {
              orderBy: { createdAt: 'asc' },
              include: { variant: { select: { sku: true, reorderLevel: true } } },
            },
          },
        });
        if (!entry) throw new NotFoundException('Stock entry not found.');
        if (entry.status === StockEntryStatus.REVERSED) {
          throw new ConflictException('This stock entry has already been reversed.');
        }
        if (entry.status !== StockEntryStatus.POSTED) {
          throw new BadRequestException('Only POSTED stock entries can be reversed.');
        }

        // Lock all involved variants in deterministic order to avoid deadlocks
        const variantIds = Array.from(new Set(entry.movements.map((m) => m.variantId))).sort();
        for (const vId of variantIds) {
          await this.lockGlobalAndWarehouseInventory(tx, vId, entry.warehouseId);
          if (entry.targetWarehouseId) {
            await this.lockGlobalAndWarehouseInventory(tx, vId, entry.targetWarehouseId);
          }
        }

        const reversalRef = await this.generateReferenceNumber('REV', tx);

        for (const mov of entry.movements) {
          const whId = mov.warehouseId || entry.warehouseId;
          const wb = await this.lockWarehouseBalance(tx, mov.variantId, whId);
          const prevOnHand = wb.onHandQuantity;
          const reverseDelta = -mov.quantity;

          // If original movement was DAMAGE or EXPIRED, restore damaged/expired buckets too
          let damagedDelta = 0;
          let expiredDelta = 0;
          if (mov.movementType === InventoryMovementType.DAMAGE && mov.quantity < 0) {
            damagedDelta = mov.quantity; // negative delta reduces damaged
          } else if (mov.movementType === InventoryMovementType.EXPIRED && mov.quantity < 0) {
            expiredDelta = mov.quantity;
          }

          const nextOnHand = prevOnHand + reverseDelta;
          const nextAvailable = nextOnHand - wb.reservedQuantity;
          const nextDamaged = Math.max(0, wb.damagedQuantity + damagedDelta);
          const nextExpired = Math.max(0, wb.expiredQuantity + expiredDelta);

          if (nextOnHand < 0 || nextAvailable < 0) {
            throw new BadRequestException(
              `Cannot reverse entry for SKU ${mov.variant.sku}: insufficient unreserved stock (${wb.availableQuantity} available).`,
            );
          }

          await tx.warehouseStockBalance.update({
            where: { id: wb.id },
            data: {
              onHandQuantity: nextOnHand,
              availableQuantity: nextAvailable,
              damagedQuantity: nextDamaged,
              expiredQuantity: nextExpired,
            },
          });

          if (mov.batchId) {
            const batchRows = await tx.$queryRaw<{
              id: string;
              on_hand_quantity: number;
              reserved_quantity: number;
              damaged_quantity: number;
              expired_quantity: number;
            }[]>`SELECT id, on_hand_quantity, reserved_quantity, damaged_quantity, expired_quantity FROM stock_batches WHERE id = ${mov.batchId} FOR UPDATE`;
            if (batchRows.length > 0) {
              const b = batchRows[0];
              const bOnHand = b.on_hand_quantity + reverseDelta;
              const bAvail = bOnHand - b.reserved_quantity;
              if (bOnHand < 0 || bAvail < 0) {
                throw new BadRequestException(
                  `Cannot reverse batch movement for SKU ${mov.variant.sku}: insufficient batch stock.`,
                );
              }
              await tx.stockBatch.update({
                where: { id: b.id },
                data: {
                  onHandQuantity: bOnHand,
                  availableQuantity: bAvail,
                  damagedQuantity: Math.max(0, b.damaged_quantity + damagedDelta),
                  expiredQuantity: Math.max(0, b.expired_quantity + expiredDelta),
                  status: bOnHand <= 0 ? StockBatchStatus.DEPLETED : StockBatchStatus.ACTIVE,
                },
              });
            }
          }

          await this.syncGlobalVariantInventory(tx, mov.variantId);

          await tx.inventoryMovement.create({
            data: {
              referenceNumber: reversalRef,
              variantId: mov.variantId,
              warehouseId: whId,
              batchId: mov.batchId,
              stockEntryId: entry.id,
              reversedMovementId: mov.id,
              movementType: InventoryMovementType.REVERSAL,
              quantity: reverseDelta,
              previousQuantity: prevOnHand,
              newQuantity: nextOnHand,
              balanceAfter: nextOnHand,
              referenceType: 'STOCK_ENTRY_REVERSAL',
              referenceId: entry.id,
              reason: `Reversal of ${entry.referenceNumber}: ${reason.trim()}`,
              createdById: userId,
            },
          });
        }

        await tx.stockEntry.update({
          where: { id },
          data: {
            status: StockEntryStatus.REVERSED,
            reversedById: userId,
            reversedAt: new Date(),
            reversalReason: reason.trim(),
          },
        });
      },
      { timeout: 20000 },
    );

    await this.auditLogsService.log({
      userId,
      action: 'REVERSE_STOCK_ENTRY',
      module: 'INVENTORY',
      recordId: id,
      newValues: { reason: reason.trim() },
    });

    return this.getStockEntry(id);
  }

  // =========================================================================
  // 3. INDIVIDUAL SKU ADJUSTMENT & PURCHASE RECEIPT HELPER
  // =========================================================================

  async adjustSingleSku(dto: StockAdjustmentDto, userId: string) {
    if (dto.idempotencyKey) {
      const existing = await this.prisma.stockEntry.findUnique({
        where: { idempotencyKey: dto.idempotencyKey },
      });
      if (existing) {
        return this.getStockEntry(existing.id);
      }
    }

    let entryType: StockEntryType = StockEntryType.STOCK_ADJUSTMENT;
    let adjustmentMode: StockAdjustmentMode = StockAdjustmentMode.DELTA;
    let enteredQuantity = dto.quantity;

    if (dto.method === 'SET_ACTUAL') {
      adjustmentMode = StockAdjustmentMode.SET_ACTUAL;
    } else if (dto.method === 'INCREASE') {
      adjustmentMode = StockAdjustmentMode.DELTA;
      enteredQuantity = Math.abs(dto.quantity);
    } else if (dto.method === 'DECREASE') {
      adjustmentMode = StockAdjustmentMode.DELTA;
      enteredQuantity = -Math.abs(dto.quantity);
    } else if (dto.method === 'MARK_DAMAGED') {
      entryType = StockEntryType.DAMAGED_STOCK;
      adjustmentMode = StockAdjustmentMode.DELTA;
      enteredQuantity = -Math.abs(dto.quantity);
    } else if (dto.method === 'MARK_EXPIRED') {
      entryType = StockEntryType.EXPIRED_STOCK;
      adjustmentMode = StockAdjustmentMode.DELTA;
      enteredQuantity = -Math.abs(dto.quantity);
    }

    return this.createStockEntry(
      {
        entryType,
        warehouseId: dto.warehouseId,
        notes: dto.notes,
        idempotencyKey: dto.idempotencyKey,
        postImmediately: true,
        items: [
          {
            variantId: dto.variantId,
            adjustmentMode,
            enteredQuantity,
            reason: dto.reason,
            notes: dto.notes,
            batchNumber: dto.batchNumber,
            manufacturingDate: dto.manufacturingDate,
            expiryDate: dto.expiryDate,
            bestBeforeDate: dto.bestBeforeDate,
          },
        ],
      },
      userId,
      true,
    );
  }

  /**
   * Shared service method for Purchase Goods Receipt integration.
   * Ensures purchases only add stock when goods are received and prevents duplicate receipt posting.
   */
  async receivePurchaseGoods(
    params: {
      purchaseOrderReference: string;
      supplierName?: string;
      warehouseId?: string;
      notes?: string;
      idempotencyKey?: string;
      items: {
        variantId: string;
        quantityReceived: number;
        unitCost?: number;
        batchNumber?: string;
        manufacturingDate?: string;
        expiryDate?: string;
      }[];
    },
    userId: string,
  ) {
    if (!params.items.length) {
      throw new BadRequestException('At least one received item is required.');
    }
    const idempotencyKey =
      params.idempotencyKey || `PO-RECEIPT-${params.purchaseOrderReference.trim().toUpperCase()}`;

    return this.createStockEntry(
      {
        entryType: StockEntryType.PURCHASE_STOCK,
        warehouseId: params.warehouseId,
        supplierName: params.supplierName,
        externalReference: params.purchaseOrderReference,
        notes: params.notes || `Goods receipt for ${params.purchaseOrderReference}`,
        idempotencyKey,
        postImmediately: true,
        items: params.items.map((item) => ({
          variantId: item.variantId,
          adjustmentMode: StockAdjustmentMode.DELTA,
          enteredQuantity: Math.abs(item.quantityReceived),
          reason: `Purchase receipt ${params.purchaseOrderReference}`,
          unitCost: item.unitCost,
          batchNumber: item.batchNumber,
          manufacturingDate: item.manufacturingDate,
          expiryDate: item.expiryDate,
        })),
      },
      userId,
      true,
    );
  }

  // =========================================================================
  // 4. STOCK MOVEMENT HISTORY (PERMANENT IMMUTABLE LEDGER)
  // =========================================================================

  async findMovements(query: StockMovementQueryDto) {
    const page = Math.max(1, query.page || 1);
    const limit = Math.max(1, Math.min(100, query.limit || 25));
    const where: Prisma.InventoryMovementWhereInput = {};

    if (query.variantId) where.variantId = query.variantId;
    if (query.warehouseId) where.warehouseId = query.warehouseId;
    if (query.movementType) where.movementType = query.movementType;
    if (query.userId) where.createdById = query.userId;
    if (query.productId) where.variant = { productId: query.productId };
    if (query.sku?.trim()) {
      where.variant = {
        ...(where.variant as Prisma.ProductVariantWhereInput | undefined),
        sku: { contains: query.sku.trim() },
      };
    }
    if (query.referenceNumber?.trim()) {
      where.referenceNumber = { contains: query.referenceNumber.trim() };
    }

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
        { reason: { contains: term } },
        { variant: { sku: { contains: term } } },
        { variant: { name: { contains: term } } },
        { variant: { product: { name: { contains: term } } } },
      ];
    }

    const [rows, total] = await Promise.all([
      this.prisma.inventoryMovement.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        include: {
          variant: {
            select: {
              id: true,
              name: true,
              sku: true,
              product: { select: { id: true, name: true } },
            },
          },
          warehouse: { select: { id: true, code: true, name: true } },
          batch: { select: { id: true, batchNumber: true, expiryDate: true } },
          stockEntry: { select: { id: true, referenceNumber: true, entryType: true, status: true } },
          reversedMovement: { select: { id: true, referenceNumber: true, movementType: true } },
          createdBy: {
            select: {
              id: true,
              username: true,
              employee: { select: { firstName: true, lastName: true } },
            },
          },
        },
      }),
      this.prisma.inventoryMovement.count({ where }),
    ]);

    return createPaginatedResponse(rows, total, page, limit);
  }

  // =========================================================================
  // 5. WAREHOUSES & PAIRED STOCK TRANSFERS
  // =========================================================================

  async listWarehouses(includeInactive = false) {
    return this.prisma.warehouse.findMany({
      where: includeInactive ? undefined : { isActive: true },
      orderBy: [{ isDefault: 'desc' }, { name: 'asc' }],
      include: {
        _count: { select: { balances: true, batches: true } },
      },
    });
  }

  async createWarehouse(dto: CreateWarehouseDto, userId: string) {
    try {
      const created = await this.prisma.$transaction(async (tx) => {
        if (dto.isDefault) {
          await tx.warehouse.updateMany({ data: { isDefault: false } });
        }
        return tx.warehouse.create({
          data: {
            code: dto.code,
            name: dto.name,
            address: dto.address || null,
            city: dto.city || null,
            state: dto.state || null,
            isDefault: dto.isDefault ?? false,
            isActive: true,
          },
        });
      });

      await this.auditLogsService.log({
        userId,
        action: 'CREATE_WAREHOUSE',
        module: 'INVENTORY',
        recordId: created.id,
        newValues: { code: created.code, name: created.name },
      });
      return created;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new ConflictException('A warehouse with this code already exists.');
      }
      throw error;
    }
  }

  async updateWarehouse(id: string, dto: UpdateWarehouseDto, userId: string) {
    await this.ensureWarehouseExists(id);
    const updated = await this.prisma.$transaction(async (tx) => {
      if (dto.isDefault) {
        await tx.warehouse.updateMany({ data: { isDefault: false } });
      }
      return tx.warehouse.update({
        where: { id },
        data: {
          name: dto.name,
          address: dto.address,
          city: dto.city,
          state: dto.state,
          isActive: dto.isActive,
          isDefault: dto.isDefault,
        },
      });
    });

    await this.auditLogsService.log({
      userId,
      action: 'UPDATE_WAREHOUSE',
      module: 'INVENTORY',
      recordId: id,
      newValues: dto,
    });
    return updated;
  }

  async transferBetweenWarehouses(dto: WarehouseTransferDto, userId: string) {
    if (dto.fromWarehouseId === dto.toWarehouseId) {
      throw new BadRequestException('Source and destination warehouses must be different.');
    }
    if (dto.idempotencyKey) {
      const existing = await this.prisma.stockEntry.findUnique({
        where: { idempotencyKey: dto.idempotencyKey },
      });
      if (existing) return this.getStockEntry(existing.id);
    }

    const entryId = await this.prisma.$transaction(
      async (tx) => {
        const fromWh = await this.ensureWarehouseExists(dto.fromWarehouseId, tx);
        const toWh = await this.ensureWarehouseExists(dto.toWarehouseId, tx);
        const refNumber = await this.generateReferenceNumber('TRF', tx);

        const variantIds = Array.from(new Set(dto.items.map((i) => i.variantId))).sort();
        for (const vId of variantIds) {
          await this.lockGlobalAndWarehouseInventory(tx, vId, fromWh.id);
          await this.lockGlobalAndWarehouseInventory(tx, vId, toWh.id);
        }

        const entry = await tx.stockEntry.create({
          data: {
            referenceNumber: refNumber,
            entryType: StockEntryType.WAREHOUSE_TRANSFER,
            status: StockEntryStatus.POSTED,
            entryDate: new Date(),
            warehouseId: fromWh.id,
            targetWarehouseId: toWh.id,
            notes: dto.notes || `Transfer from ${fromWh.code} to ${toWh.code}`,
            idempotencyKey: dto.idempotencyKey || null,
            createdById: userId,
            postedById: userId,
            postedAt: new Date(),
          },
        });

        for (const item of dto.items) {
          const variant = await tx.productVariant.findUnique({ where: { id: item.variantId } });
          if (!variant) throw new NotFoundException(`Variant ${item.variantId} not found.`);

          const fromBal = await this.lockWarehouseBalance(tx, item.variantId, fromWh.id);
          const toBal = await this.lockWarehouseBalance(tx, item.variantId, toWh.id);

          if (fromBal.availableQuantity < item.quantity) {
            throw new BadRequestException(
              `Insufficient available stock for SKU ${variant.sku} in ${fromWh.name} (${fromBal.availableQuantity} available, ${item.quantity} requested).`,
            );
          }

          const fromNewOnHand = fromBal.onHandQuantity - item.quantity;
          const fromNewAvail = fromNewOnHand - fromBal.reservedQuantity;
          const toNewOnHand = toBal.onHandQuantity + item.quantity;
          const toNewAvail = toNewOnHand - toBal.reservedQuantity;

          await tx.warehouseStockBalance.update({
            where: { id: fromBal.id },
            data: { onHandQuantity: fromNewOnHand, availableQuantity: fromNewAvail },
          });
          await tx.warehouseStockBalance.update({
            where: { id: toBal.id },
            data: { onHandQuantity: toNewOnHand, availableQuantity: toNewAvail },
          });

          await tx.stockEntryItem.create({
            data: {
              stockEntryId: entry.id,
              variantId: item.variantId,
              adjustmentMode: StockAdjustmentMode.DELTA,
              enteredQuantity: item.quantity,
              previousQuantity: fromBal.onHandQuantity,
              quantityChange: item.quantity,
              newQuantity: fromNewOnHand,
              reason: `Transfer ${fromWh.code} -> ${toWh.code}`,
              notes: item.notes || null,
              batchId: item.batchId || null,
            },
          });

          await tx.inventoryMovement.create({
            data: {
              referenceNumber: refNumber,
              variantId: item.variantId,
              warehouseId: fromWh.id,
              batchId: item.batchId || null,
              stockEntryId: entry.id,
              movementType: InventoryMovementType.TRANSFER_OUT,
              quantity: -item.quantity,
              previousQuantity: fromBal.onHandQuantity,
              newQuantity: fromNewOnHand,
              balanceAfter: fromNewOnHand,
              referenceType: 'WAREHOUSE_TRANSFER',
              referenceId: entry.id,
              reason: `Transfer out to ${toWh.name}`,
              notes: item.notes || null,
              createdById: userId,
            },
          });

          await tx.inventoryMovement.create({
            data: {
              referenceNumber: refNumber,
              variantId: item.variantId,
              warehouseId: toWh.id,
              stockEntryId: entry.id,
              movementType: InventoryMovementType.TRANSFER_IN,
              quantity: item.quantity,
              previousQuantity: toBal.onHandQuantity,
              newQuantity: toNewOnHand,
              balanceAfter: toNewOnHand,
              referenceType: 'WAREHOUSE_TRANSFER',
              referenceId: entry.id,
              reason: `Transfer in from ${fromWh.name}`,
              notes: item.notes || null,
              createdById: userId,
            },
          });

          await this.syncGlobalVariantInventory(tx, item.variantId);
        }

        return entry.id;
      },
      { timeout: 20000 },
    );

    await this.auditLogsService.log({
      userId,
      action: 'WAREHOUSE_TRANSFER',
      module: 'INVENTORY',
      recordId: entryId,
      newValues: { from: dto.fromWarehouseId, to: dto.toWarehouseId, items: dto.items.length },
    });

    return this.getStockEntry(entryId);
  }

  // =========================================================================
  // 6. ORDERS INTEGRATION (CALLED INSIDE ORDERS SERVICE TRANSACTIONS)
  // =========================================================================

  /**
   * Reserves stock for a newly created order inside OrdersService.$transaction.
   */
  async reserveForOrder(
    tx: Prisma.TransactionClient,
    orderId: string,
    items: { variantId: string; quantity: number }[],
    options?: { warehouseId?: string; allowNegativeStock?: boolean },
  ) {
    const warehouseId = await this.resolveWarehouseId(options?.warehouseId, tx);
    const allowNegative = options?.allowNegativeStock ?? false;

    // Aggregate duplicate variant lines in same order and lock in deterministic order
    const aggregated = new Map<string, number>();
    for (const item of items) {
      aggregated.set(item.variantId, (aggregated.get(item.variantId) || 0) + item.quantity);
    }

    const sortedVariantIds = Array.from(aggregated.keys()).sort();
    for (const variantId of sortedVariantIds) {
      const qty = aggregated.get(variantId)!;
      const variant = await tx.productVariant.findUnique({
        where: { id: variantId },
        select: { id: true, sku: true, stockTrackingEnabled: true, reorderLevel: true },
      });
      if (!variant) throw new NotFoundException(`Product variant ${variantId} not found.`);

      const globalInv = await this.lockGlobalAndWarehouseInventory(tx, variantId, warehouseId);
      const wb = await this.lockWarehouseBalance(tx, variantId, warehouseId);
      const tracked = globalInv.stock_tracking_enabled ?? variant.stockTrackingEnabled;

      if (tracked && !allowNegative && wb.availableQuantity < qty) {
        throw new BadRequestException(
          `Insufficient available stock for SKU ${variant.sku}: requested ${qty}, available ${wb.availableQuantity}.`,
        );
      }

      const nextReserved = wb.reservedQuantity + qty;
      const nextAvailable = wb.onHandQuantity - nextReserved;

      await tx.warehouseStockBalance.update({
        where: { id: wb.id },
        data: {
          reservedQuantity: nextReserved,
          availableQuantity: nextAvailable,
        },
      });
      await this.syncGlobalVariantInventory(tx, variantId);

      await tx.inventoryReservation.create({
        data: {
          orderId,
          variantId,
          quantity: qty,
          status: StockReservationStatus.RESERVED,
        },
      });
    }
  }

  /**
   * Dispatches / fulfills reserved stock once on SHIPPED.
   * Uses FEFO batch allocation when batch tracking is enabled and batches exist.
   * Idempotent: ignores reservations already marked FULFILLED.
   */
  async fulfillOrderReservations(
    tx: Prisma.TransactionClient,
    orderId: string,
    orderNumber: string,
    userId?: string,
    warehouseId?: string,
  ) {
    const resolvedWh = await this.resolveWarehouseId(warehouseId, tx);
    const reservations = await tx.inventoryReservation.findMany({
      where: { orderId, status: StockReservationStatus.RESERVED },
      orderBy: { variantId: 'asc' },
    });
    if (!reservations.length) return;

    for (const res of reservations) {
      const variant = await tx.productVariant.findUnique({
        where: { id: res.variantId },
        include: { product: { select: { batchTrackingEnabled: true } } },
      });
      if (!variant) continue;

      const globalInv = await this.lockGlobalAndWarehouseInventory(tx, res.variantId, resolvedWh);
      const wb = await this.lockWarehouseBalance(tx, res.variantId, resolvedWh);
      const tracked = globalInv.stock_tracking_enabled ?? variant.stockTrackingEnabled;

      const prevOnHand = wb.onHandQuantity;
      const nextReserved = Math.max(0, wb.reservedQuantity - res.quantity);
      const nextOnHand = tracked ? Math.max(0, prevOnHand - res.quantity) : prevOnHand - res.quantity;
      const nextAvailable = nextOnHand - nextReserved;

      await tx.warehouseStockBalance.update({
        where: { id: wb.id },
        data: {
          onHandQuantity: nextOnHand,
          reservedQuantity: nextReserved,
          availableQuantity: nextAvailable,
        },
      });
      await this.syncGlobalVariantInventory(tx, res.variantId);

      // FEFO Batch allocation if batch tracking enabled and active batches exist
      const allocatedBatchId = variant.product.batchTrackingEnabled
        ? await this.allocateFefoBatches(tx, res.variantId, resolvedWh, res.quantity, orderId, orderNumber, prevOnHand, userId)
        : null;

      if (!allocatedBatchId) {
        await tx.inventoryMovement.create({
          data: {
            referenceNumber: orderNumber,
            variantId: res.variantId,
            warehouseId: resolvedWh,
            movementType: InventoryMovementType.ORDER_DISPATCH,
            quantity: -res.quantity,
            previousQuantity: prevOnHand,
            newQuantity: nextOnHand,
            balanceAfter: nextOnHand,
            referenceType: 'ORDER',
            referenceId: orderId,
            reason: `Order dispatched (${orderNumber})`,
            createdById: userId || null,
          },
        });
      }

      await tx.inventoryReservation.update({
        where: { id: res.id },
        data: { status: StockReservationStatus.FULFILLED, fulfilledAt: new Date() },
      });
    }
  }

  /**
   * Releases RESERVED stock on order cancellation, or reverses FULFILLED stock if shipped order cancelled.
   * Idempotent: prevents double release/reversal.
   */
  async releaseOrderReservations(
    tx: Prisma.TransactionClient,
    orderId: string,
    orderNumber: string,
    userId?: string,
    warehouseId?: string,
  ) {
    const resolvedWh = await this.resolveWarehouseId(warehouseId, tx);
    const activeReservations = await tx.inventoryReservation.findMany({
      where: {
        orderId,
        status: { in: [StockReservationStatus.RESERVED, StockReservationStatus.FULFILLED] },
      },
      orderBy: { variantId: 'asc' },
    });
    if (!activeReservations.length) return;

    for (const res of activeReservations) {
      await this.lockGlobalAndWarehouseInventory(tx, res.variantId, resolvedWh);
      const wb = await this.lockWarehouseBalance(tx, res.variantId, resolvedWh);

      if (res.status === StockReservationStatus.RESERVED) {
        const nextReserved = Math.max(0, wb.reservedQuantity - res.quantity);
        const nextAvailable = wb.onHandQuantity - nextReserved;
        await tx.warehouseStockBalance.update({
          where: { id: wb.id },
          data: { reservedQuantity: nextReserved, availableQuantity: nextAvailable },
        });
        await this.syncGlobalVariantInventory(tx, res.variantId);
      } else if (res.status === StockReservationStatus.FULFILLED) {
        // Order had already dispatched physical stock; restore it via ORDER_CANCELLATION movement
        const prevOnHand = wb.onHandQuantity;
        const nextOnHand = prevOnHand + res.quantity;
        const nextAvailable = nextOnHand - wb.reservedQuantity;
        await tx.warehouseStockBalance.update({
          where: { id: wb.id },
          data: { onHandQuantity: nextOnHand, availableQuantity: nextAvailable },
        });
        await this.syncGlobalVariantInventory(tx, res.variantId);
        await tx.inventoryMovement.create({
          data: {
            referenceNumber: orderNumber,
            variantId: res.variantId,
            warehouseId: resolvedWh,
            movementType: InventoryMovementType.ORDER_CANCELLATION,
            quantity: res.quantity,
            previousQuantity: prevOnHand,
            newQuantity: nextOnHand,
            balanceAfter: nextOnHand,
            referenceType: 'ORDER',
            referenceId: orderId,
            reason: `Order cancelled after dispatch (${orderNumber})`,
            createdById: userId || null,
          },
        });
      }

      await tx.inventoryReservation.update({
        where: { id: res.id },
        data: { status: StockReservationStatus.RELEASED, releasedAt: new Date() },
      });
    }
  }

  /**
   * Restocks customer returns ONLY when inspection has approved restocking.
   * Idempotent per returnNumber.
   */
  async restockOrderReturn(
    tx: Prisma.TransactionClient,
    orderId: string,
    returnId: string,
    returnNumber: string,
    items: { variantId: string; quantity: number }[],
    userId?: string,
    warehouseId?: string,
  ) {
    const alreadyRestocked = await tx.inventoryMovement.count({
      where: { referenceType: 'ORDER_RETURN', referenceId: returnId },
    });
    if (alreadyRestocked > 0) return;

    const resolvedWh = await this.resolveWarehouseId(warehouseId, tx);
    const sorted = [...items].sort((a, b) => a.variantId.localeCompare(b.variantId));

    for (const item of sorted) {
      await this.lockGlobalAndWarehouseInventory(tx, item.variantId, resolvedWh);
      const wb = await this.lockWarehouseBalance(tx, item.variantId, resolvedWh);
      const prevOnHand = wb.onHandQuantity;
      const nextOnHand = prevOnHand + item.quantity;
      const nextAvailable = nextOnHand - wb.reservedQuantity;

      await tx.warehouseStockBalance.update({
        where: { id: wb.id },
        data: { onHandQuantity: nextOnHand, availableQuantity: nextAvailable },
      });
      await this.syncGlobalVariantInventory(tx, item.variantId);

      await tx.inventoryMovement.create({
        data: {
          referenceNumber: returnNumber,
          variantId: item.variantId,
          warehouseId: resolvedWh,
          movementType: InventoryMovementType.CUSTOMER_RETURN,
          quantity: item.quantity,
          previousQuantity: prevOnHand,
          newQuantity: nextOnHand,
          balanceAfter: nextOnHand,
          referenceType: 'ORDER_RETURN',
          referenceId: returnId,
          reason: `QC-approved customer return restock (${returnNumber}, order ${orderId})`,
          createdById: userId || null,
        },
      });
    }
  }

  // =========================================================================
  // 7. INTERNAL ATOMIC HELPERS (LOCKING, SYNC, BATCH ALLOCATION)
  // =========================================================================

  async resolveWarehouseId(warehouseId?: string, tx?: Prisma.TransactionClient): Promise<string> {
    const db = tx || this.prisma;
    if (warehouseId) {
      const wh = await db.warehouse.findUnique({ where: { id: warehouseId } });
      if (!wh || !wh.isActive) {
        throw new NotFoundException('Selected warehouse was not found or is inactive.');
      }
      return wh.id;
    }

    let defaultWh = await db.warehouse.findFirst({
      where: { isDefault: true, isActive: true },
    });
    if (!defaultWh) {
      defaultWh = await db.warehouse.findFirst({ where: { isActive: true } });
    }
    if (!defaultWh) {
      defaultWh = await db.warehouse.create({
        data: {
          code: 'MAIN',
          name: 'Main Warehouse (Delhi)',
          city: 'New Delhi',
          state: 'Delhi',
          isDefault: true,
          isActive: true,
        },
      });
    }
    return defaultWh.id;
  }

  private async ensureWarehouseExists(id: string, tx?: Prisma.TransactionClient) {
    const db = tx || this.prisma;
    const wh = await db.warehouse.findUnique({ where: { id } });
    if (!wh) throw new NotFoundException('Warehouse not found.');
    return wh;
  }

  private async ensureWarehouseBalance(
    tx: Prisma.TransactionClient,
    variantId: string,
    warehouseId: string,
    defaultReorderLevel = 0,
  ) {
    let wb = await tx.warehouseStockBalance.findUnique({
      where: { variantId_warehouseId: { variantId, warehouseId } },
    });
    if (!wb) {
      wb = await tx.warehouseStockBalance.create({
        data: {
          variantId,
          warehouseId,
          onHandQuantity: 0,
          reservedQuantity: 0,
          availableQuantity: 0,
          damagedQuantity: 0,
          expiredQuantity: 0,
          reorderLevel: defaultReorderLevel,
        },
      });
    }
    return wb;
  }

  private async lockGlobalAndWarehouseInventory(
    tx: Prisma.TransactionClient,
    variantId: string,
    warehouseId: string,
  ) {
    let rows = await tx.$queryRaw<
      {
        id: string;
        on_hand_stock: number;
        available_stock: number;
        reserved_stock: number;
        stock_tracking_enabled: boolean;
      }[]
    >`SELECT id, on_hand_stock, available_stock, reserved_stock, stock_tracking_enabled FROM product_variant_inventory WHERE variant_id = ${variantId} FOR UPDATE`;

    if (!rows.length) {
      const variant = await tx.productVariant.findUnique({
        where: { id: variantId },
        select: { reorderLevel: true, warehouseLocation: true, stockTrackingEnabled: true },
      });
      await tx.$executeRaw`
        INSERT IGNORE INTO product_variant_inventory
          (id, variant_id, on_hand_stock, available_stock, reserved_stock, damaged_stock, expired_stock, reorder_level, warehouse_location, stock_tracking_enabled, created_at, updated_at)
        VALUES
          (UUID(), ${variantId}, 0, 0, 0, 0, 0, ${variant?.reorderLevel ?? 0}, ${variant?.warehouseLocation ?? null}, ${variant?.stockTrackingEnabled ?? true}, NOW(3), NOW(3))
      `;
      rows = await tx.$queryRaw<
        {
          id: string;
          on_hand_stock: number;
          available_stock: number;
          reserved_stock: number;
          stock_tracking_enabled: boolean;
        }[]
      >`SELECT id, on_hand_stock, available_stock, reserved_stock, stock_tracking_enabled FROM product_variant_inventory WHERE variant_id = ${variantId} FOR UPDATE`;
    }

    const whRows = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM warehouse_stock_balances WHERE variant_id = ${variantId} AND warehouse_id = ${warehouseId} FOR UPDATE
    `;
    if (!whRows.length) {
      const variant = await tx.productVariant.findUnique({
        where: { id: variantId },
        select: { reorderLevel: true },
      });
      await tx.$executeRaw`
        INSERT IGNORE INTO warehouse_stock_balances
          (id, variant_id, warehouse_id, on_hand_quantity, reserved_quantity, available_quantity, damaged_quantity, expired_quantity, reorder_level, updated_at)
        VALUES
          (UUID(), ${variantId}, ${warehouseId}, 0, 0, 0, 0, 0, ${variant?.reorderLevel ?? 0}, NOW(3))
      `;
    }

    return rows[0];
  }

  private async withDeadlockRetry<T>(fn: () => Promise<T>, maxRetries = 4): Promise<T> {
    let attempt = 0;
    while (true) {
      try {
        return await fn();
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        const code = (err as { code?: string })?.code;
        const isDeadlock =
          code === 'P2034' ||
          msg.includes('1213') ||
          msg.includes('Deadlock found');
        if (!isDeadlock || attempt >= maxRetries) {
          throw err;
        }
        attempt += 1;
        await new Promise((res) => setTimeout(res, 25 + Math.floor(Math.random() * 60)));
      }
    }
  }

  private async lockWarehouseBalance(
    tx: Prisma.TransactionClient,
    variantId: string,
    warehouseId: string,
  ) {
    const rows = await tx.$queryRaw<
      {
        id: string;
        on_hand_quantity: number;
        reserved_quantity: number;
        available_quantity: number;
        damaged_quantity: number;
        expired_quantity: number;
      }[]
    >`SELECT id, on_hand_quantity, reserved_quantity, available_quantity, damaged_quantity, expired_quantity FROM warehouse_stock_balances WHERE variant_id = ${variantId} AND warehouse_id = ${warehouseId} FOR UPDATE`;

    if (!rows.length) {
      throw new NotFoundException('Warehouse stock balance row missing.');
    }
    const r = rows[0];
    return {
      id: r.id,
      onHandQuantity: r.on_hand_quantity,
      reservedQuantity: r.reserved_quantity,
      availableQuantity: r.available_quantity,
      damagedQuantity: r.damaged_quantity,
      expiredQuantity: r.expired_quantity,
    };
  }

  async syncGlobalVariantInventory(tx: Prisma.TransactionClient, variantId: string) {
    const agg = await tx.warehouseStockBalance.aggregate({
      where: { variantId },
      _sum: {
        onHandQuantity: true,
        reservedQuantity: true,
        availableQuantity: true,
        damagedQuantity: true,
        expiredQuantity: true,
      },
    });
    const onHand = agg._sum.onHandQuantity ?? 0;
    const reserved = agg._sum.reservedQuantity ?? 0;
    const available = agg._sum.availableQuantity ?? 0;
    const damaged = agg._sum.damagedQuantity ?? 0;
    const expired = agg._sum.expiredQuantity ?? 0;

    await tx.productVariantInventory.updateMany({
      where: { variantId },
      data: {
        onHandStock: onHand,
        reservedStock: reserved,
        availableStock: available,
        damagedStock: damaged,
        expiredStock: expired,
      },
    });
  }

  private async executePostStockEntry(
    tx: Prisma.TransactionClient,
    entryId: string,
    userId: string,
  ) {
    await tx.$queryRaw`SELECT id FROM stock_entries WHERE id = ${entryId} FOR UPDATE`;
    const entry = await tx.stockEntry.findUnique({
      where: { id: entryId },
      include: {
        items: {
          include: {
            variant: {
              include: { product: { select: { id: true, name: true, batchTrackingEnabled: true } } },
            },
          },
        },
      },
    });
    if (!entry) throw new NotFoundException('Stock entry not found.');
    if (entry.status === StockEntryStatus.POSTED) {
      throw new ConflictException('This stock entry has already been posted.');
    }
    if (entry.status !== StockEntryStatus.DRAFT) {
      throw new BadRequestException(`Cannot post a stock entry in ${entry.status} status.`);
    }
    if (!entry.items.length) {
      throw new BadRequestException('Stock entry contains no items.');
    }

    // Lock all involved variants in sorted order
    const sortedItems = [...entry.items].sort((a, b) => a.variantId.localeCompare(b.variantId));
    for (const item of sortedItems) {
      await this.lockGlobalAndWarehouseInventory(tx, item.variantId, entry.warehouseId);
      if (entry.targetWarehouseId) {
        await this.lockGlobalAndWarehouseInventory(tx, item.variantId, entry.targetWarehouseId);
      }
    }

    let postedMovementsCount = 0;

    for (const item of sortedItems) {
      const wb = await this.lockWarehouseBalance(tx, item.variantId, entry.warehouseId);
      const prevOnHand = wb.onHandQuantity;
      const { delta, newQty } = this.computeDelta(
        entry.entryType,
        item.adjustmentMode,
        item.enteredQuantity,
        prevOnHand,
      );

      // Update item snapshot with actual locked previousQuantity & delta
      await tx.stockEntryItem.update({
        where: { id: item.id },
        data: {
          previousQuantity: prevOnHand,
          quantityChange: delta,
          newQuantity: newQty,
        },
      });

      // Unchanged rows MUST NOT create inventory movements
      if (delta === 0) {
        continue;
      }

      // Opening Stock rule: cannot be added twice if active ledger movements already exist
      if (entry.entryType === StockEntryType.OPENING_STOCK) {
        const activeLedgerCount = await tx.inventoryMovement.count({
          where: {
            variantId: item.variantId,
            movementType: { not: InventoryMovementType.REVERSAL },
            reversals: { none: {} },
          },
        });
        if (activeLedgerCount > 0) {
          throw new BadRequestException(
            `Opening stock already recorded for SKU ${item.variant.sku}. Use Stock Adjustment or Physical Stock Count for corrections.`,
          );
        }
        if (delta < 0) {
          throw new BadRequestException(
            `Opening stock quantity for SKU ${item.variant.sku} cannot be negative.`,
          );
        }
      }

      // Negative stock guard
      const nextAvailable = newQty - wb.reservedQuantity;
      if (newQty < 0 || nextAvailable < 0) {
        throw new BadRequestException(
          `Negative stock prevented for SKU ${item.variant.sku}: current on-hand ${prevOnHand}, reserved ${wb.reservedQuantity}, attempted change ${delta}.`,
        );
      }

      let damagedDelta = 0;
      let expiredDelta = 0;
      if (entry.entryType === StockEntryType.DAMAGED_STOCK && delta < 0) {
        damagedDelta = Math.abs(delta);
      } else if (entry.entryType === StockEntryType.EXPIRED_STOCK && delta < 0) {
        expiredDelta = Math.abs(delta);
      }

      await tx.warehouseStockBalance.update({
        where: { id: wb.id },
        data: {
          onHandQuantity: newQty,
          availableQuantity: nextAvailable,
          damagedQuantity: wb.damagedQuantity + damagedDelta,
          expiredQuantity: wb.expiredQuantity + expiredDelta,
        },
      });

      // Handle batch tracking if batchNumber provided
      let resolvedBatchId: string | null = item.batchId;
      if (item.batchNumber?.trim()) {
        resolvedBatchId = await this.upsertAndAdjustBatch(
          tx,
          {
            variantId: item.variantId,
            warehouseId: entry.warehouseId,
            batchNumber: item.batchNumber.trim().toUpperCase(),
            delta,
            damagedDelta,
            expiredDelta,
            manufacturingDate: item.manufacturingDate,
            expiryDate: item.expiryDate,
            bestBeforeDate: item.bestBeforeDate,
            sku: item.variant.sku,
          },
        );
        await tx.stockEntryItem.update({
          where: { id: item.id },
          data: { batchId: resolvedBatchId },
        });
      }

      await this.syncGlobalVariantInventory(tx, item.variantId);

      // Update openingStock field on ProductVariant ONLY on initial OPENING_STOCK
      if (entry.entryType === StockEntryType.OPENING_STOCK) {
        await tx.productVariant.update({
          where: { id: item.variantId },
          data: { openingStock: newQty },
        });
      }

      const movementType = this.mapEntryTypeToMovementType(entry.entryType, delta);
      await tx.inventoryMovement.create({
        data: {
          referenceNumber: entry.referenceNumber,
          variantId: item.variantId,
          warehouseId: entry.warehouseId,
          batchId: resolvedBatchId,
          stockEntryId: entry.id,
          movementType,
          quantity: delta,
          previousQuantity: prevOnHand,
          newQuantity: newQty,
          balanceAfter: newQty,
          referenceType: 'STOCK_ENTRY',
          referenceId: entry.id,
          reason: item.reason || entry.notes || this.defaultReasonForEntryType(entry.entryType),
          notes: item.notes || entry.notes || null,
          createdById: userId,
        },
      });
      postedMovementsCount += 1;
    }

    if (postedMovementsCount === 0) {
      throw new BadRequestException(
        'No stock changes detected across any selected SKUs. Unchanged rows do not create stock movements.',
      );
    }

    await tx.stockEntry.update({
      where: { id: entry.id },
      data: {
        status: StockEntryStatus.POSTED,
        postedById: userId,
        postedAt: new Date(),
      },
    });
  }

  private async upsertAndAdjustBatch(
    tx: Prisma.TransactionClient,
    params: {
      variantId: string;
      warehouseId: string;
      batchNumber: string;
      delta: number;
      damagedDelta: number;
      expiredDelta: number;
      manufacturingDate: Date | null;
      expiryDate: Date | null;
      bestBeforeDate: Date | null;
      sku: string;
    },
  ): Promise<string> {
    const existing = await tx.stockBatch.findUnique({
      where: {
        variantId_warehouseId_batchNumber: {
          variantId: params.variantId,
          warehouseId: params.warehouseId,
          batchNumber: params.batchNumber,
        },
      },
    });

    if (!existing) {
      if (params.delta < 0) {
        throw new BadRequestException(
          `Batch ${params.batchNumber} for SKU ${params.sku} does not exist and cannot be deducted.`,
        );
      }
      const created = await tx.stockBatch.create({
        data: {
          variantId: params.variantId,
          warehouseId: params.warehouseId,
          batchNumber: params.batchNumber,
          manufacturingDate: params.manufacturingDate,
          expiryDate: params.expiryDate,
          bestBeforeDate: params.bestBeforeDate,
          initialQuantity: params.delta,
          onHandQuantity: params.delta,
          availableQuantity: params.delta,
          status:
            params.expiryDate && params.expiryDate < new Date()
              ? StockBatchStatus.EXPIRED
              : StockBatchStatus.ACTIVE,
        },
      });
      return created.id;
    }

    const locked = await tx.$queryRaw<
      {
        id: string;
        on_hand_quantity: number;
        reserved_quantity: number;
        damaged_quantity: number;
        expired_quantity: number;
      }[]
    >`SELECT id, on_hand_quantity, reserved_quantity, damaged_quantity, expired_quantity FROM stock_batches WHERE id = ${existing.id} FOR UPDATE`;
    const b = locked[0];
    const nextOnHand = b.on_hand_quantity + params.delta;
    const nextAvail = nextOnHand - b.reserved_quantity;
    if (nextOnHand < 0 || nextAvail < 0) {
      throw new BadRequestException(
        `Insufficient stock in batch ${params.batchNumber} for SKU ${params.sku}.`,
      );
    }

    await tx.stockBatch.update({
      where: { id: b.id },
      data: {
        onHandQuantity: nextOnHand,
        availableQuantity: nextAvail,
        damagedQuantity: b.damaged_quantity + params.damagedDelta,
        expiredQuantity: b.expired_quantity + params.expiredDelta,
        manufacturingDate: params.manufacturingDate ?? existing.manufacturingDate,
        expiryDate: params.expiryDate ?? existing.expiryDate,
        bestBeforeDate: params.bestBeforeDate ?? existing.bestBeforeDate,
        status:
          nextOnHand <= 0
            ? StockBatchStatus.DEPLETED
            : existing.status === StockBatchStatus.DEPLETED
              ? StockBatchStatus.ACTIVE
              : existing.status,
      },
    });
    return b.id;
  }

  /**
   * FEFO (First Expiry, First Out) allocation for order dispatch.
   */
  private async allocateFefoBatches(
    tx: Prisma.TransactionClient,
    variantId: string,
    warehouseId: string,
    quantityNeeded: number,
    orderId: string,
    orderNumber: string,
    initialVariantOnHand: number,
    userId?: string,
  ): Promise<boolean> {
    const batches = await tx.$queryRaw<
      {
        id: string;
        batch_number: string;
        available_quantity: number;
        on_hand_quantity: number;
        reserved_quantity: number;
      }[]
    >`
      SELECT id, batch_number, available_quantity, on_hand_quantity, reserved_quantity
      FROM stock_batches
      WHERE variant_id = ${variantId}
        AND warehouse_id = ${warehouseId}
        AND status = 'ACTIVE'
        AND on_hand_quantity > 0
        AND (expiry_date IS NULL OR expiry_date >= NOW())
      ORDER BY (expiry_date IS NULL) ASC, expiry_date ASC, created_at ASC
      FOR UPDATE
    `;

    if (!batches.length) return false;

    let remaining = quantityNeeded;
    let runningBalance = initialVariantOnHand;

    for (const batch of batches) {
      if (remaining <= 0) break;
      const allocatable = Math.min(remaining, batch.on_hand_quantity);
      if (allocatable <= 0) continue;

      const nextBatchOnHand = batch.on_hand_quantity - allocatable;
      const nextBatchAvail = Math.max(0, nextBatchOnHand - batch.reserved_quantity);

      await tx.stockBatch.update({
        where: { id: batch.id },
        data: {
          onHandQuantity: nextBatchOnHand,
          availableQuantity: nextBatchAvail,
          status: nextBatchOnHand <= 0 ? StockBatchStatus.DEPLETED : StockBatchStatus.ACTIVE,
        },
      });

      const prevRunning = runningBalance;
      runningBalance -= allocatable;

      await tx.inventoryMovement.create({
        data: {
          referenceNumber: orderNumber,
          variantId,
          warehouseId,
          batchId: batch.id,
          movementType: InventoryMovementType.ORDER_DISPATCH,
          quantity: -allocatable,
          previousQuantity: prevRunning,
          newQuantity: runningBalance,
          balanceAfter: runningBalance,
          referenceType: 'ORDER',
          referenceId: orderId,
          reason: `Order dispatched via FEFO batch ${batch.batch_number} (${orderNumber})`,
          createdById: userId || null,
        },
      });

      remaining -= allocatable;
    }

    if (remaining > 0) {
      const prevRunning = runningBalance;
      runningBalance -= remaining;
      await tx.inventoryMovement.create({
        data: {
          referenceNumber: orderNumber,
          variantId,
          warehouseId,
          movementType: InventoryMovementType.ORDER_DISPATCH,
          quantity: -remaining,
          previousQuantity: prevRunning,
          newQuantity: runningBalance,
          balanceAfter: runningBalance,
          referenceType: 'ORDER',
          referenceId: orderId,
          reason: `Order dispatched unbatched remainder (${orderNumber})`,
          createdById: userId || null,
        },
      });
    }

    return true;
  }

  private computeDelta(
    entryType: StockEntryType,
    mode: StockAdjustmentMode,
    enteredQuantity: number,
    prevOnHand: number,
  ): { delta: number; newQty: number } {
    if (entryType === StockEntryType.OPENING_STOCK || mode === StockAdjustmentMode.SET_ACTUAL) {
      const delta = enteredQuantity - prevOnHand;
      return { delta, newQty: enteredQuantity };
    }
    if (entryType === StockEntryType.DAMAGED_STOCK || entryType === StockEntryType.EXPIRED_STOCK) {
      const deduction = -Math.abs(enteredQuantity);
      return { delta: deduction, newQty: prevOnHand + deduction };
    }
    return { delta: enteredQuantity, newQty: prevOnHand + enteredQuantity };
  }

  private mapEntryTypeToMovementType(entryType: StockEntryType, delta: number): InventoryMovementType {
    switch (entryType) {
      case StockEntryType.OPENING_STOCK:
        return InventoryMovementType.OPENING_STOCK;
      case StockEntryType.PURCHASE_STOCK:
        return InventoryMovementType.PURCHASE_RECEIPT;
      case StockEntryType.PRODUCTION_STOCK:
        return InventoryMovementType.PRODUCTION;
      case StockEntryType.CUSTOMER_RETURN:
        return InventoryMovementType.CUSTOMER_RETURN;
      case StockEntryType.DAMAGED_STOCK:
        return InventoryMovementType.DAMAGE;
      case StockEntryType.EXPIRED_STOCK:
        return InventoryMovementType.EXPIRED;
      case StockEntryType.WAREHOUSE_TRANSFER:
        return delta < 0 ? InventoryMovementType.TRANSFER_OUT : InventoryMovementType.TRANSFER_IN;
      case StockEntryType.OTHER_ADDITION:
      case StockEntryType.STOCK_ADJUSTMENT:
      default:
        return InventoryMovementType.ADJUSTMENT;
    }
  }

  private defaultReasonForEntryType(entryType: StockEntryType): string {
    switch (entryType) {
      case StockEntryType.OPENING_STOCK:
        return 'Opening stock entry';
      case StockEntryType.PURCHASE_STOCK:
        return 'Purchase stock receipt';
      case StockEntryType.PRODUCTION_STOCK:
        return 'Production batch output';
      case StockEntryType.CUSTOMER_RETURN:
        return 'Customer return restock';
      case StockEntryType.DAMAGED_STOCK:
        return 'Marked as damaged stock';
      case StockEntryType.EXPIRED_STOCK:
        return 'Marked as expired stock';
      case StockEntryType.OTHER_ADDITION:
        return 'Other stock addition';
      default:
        return 'Stock adjustment';
    }
  }

  private ensureUniqueVariantsInItems(items: StockEntryItemDto[]) {
    const seen = new Set<string>();
    for (const item of items) {
      const key = `${item.variantId}::${item.batchNumber?.trim().toUpperCase() || ''}`;
      if (seen.has(key)) {
        throw new BadRequestException(
          'Duplicate SKU (and batch) entries are not allowed within the same stock entry.',
        );
      }
      seen.add(key);
    }
  }

  async generateReferenceNumber(prefix: string, tx?: Prisma.TransactionClient): Promise<string> {
    const db = tx || this.prisma;
    const year = new Date().getFullYear();
    const count =
      prefix === 'SC'
        ? await db.stockCount.count()
        : await db.stockEntry.count();
    const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
    return `${prefix}-${year}-${String(count + 1).padStart(5, '0')}-${rand}`;
  }
}
