import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  InventoryMovementType,
  Prisma,
  StockBatchStatus,
} from '@prisma/client';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { createPaginatedResponse } from '../common/pagination/pagination.dto';
import { PrismaService } from '../database/prisma.service';
import { BatchQueryDto, UpdateBatchStatusDto } from './dto/inventory.dto';
import { InventoryService } from './inventory.service';

@Injectable()
export class StockBatchesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventoryService: InventoryService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async listBatches(query: BatchQueryDto) {
    const page = Math.max(1, query.page || 1);
    const limit = Math.max(1, Math.min(100, query.limit || 25));
    const now = new Date();
    const where: Prisma.StockBatchWhereInput = {};

    if (query.variantId) where.variantId = query.variantId;
    if (query.warehouseId) where.warehouseId = query.warehouseId;
    if (query.status) where.status = query.status;

    if (query.search?.trim()) {
      const term = query.search.trim();
      where.OR = [
        { batchNumber: { contains: term } },
        { variant: { sku: { contains: term } } },
        { variant: { name: { contains: term } } },
        { variant: { product: { name: { contains: term } } } },
      ];
    }

    if (query.expiryFilter && query.expiryFilter !== 'ALL') {
      if (query.expiryFilter === 'EXPIRED') {
        where.OR = [
          { status: StockBatchStatus.EXPIRED },
          { expiryDate: { lt: now } },
        ];
      } else if (query.expiryFilter === 'ACTIVE') {
        where.status = StockBatchStatus.ACTIVE;
        where.onHandQuantity = { gt: 0 };
      } else {
        const days =
          query.expiryFilter === 'EXPIRING_30'
            ? 30
            : query.expiryFilter === 'EXPIRING_60'
              ? 60
              : 90;
        const limitDate = new Date(now.getTime() + days * 86400000);
        where.expiryDate = { gte: now, lte: limitDate };
        where.onHandQuantity = { gt: 0 };
      }
    }

    const [rows, total, expiredAlert, exp30Alert, exp60Alert, exp90Alert] = await Promise.all([
      this.prisma.stockBatch.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: [{ expiryDate: 'asc' }, { createdAt: 'desc' }],
        include: {
          warehouse: { select: { id: true, code: true, name: true } },
          variant: {
            select: {
              id: true,
              name: true,
              sku: true,
              product: { select: { id: true, name: true } },
            },
          },
        },
      }),
      this.prisma.stockBatch.count({ where }),
      this.prisma.stockBatch.count({
        where: {
          onHandQuantity: { gt: 0 },
          OR: [{ status: StockBatchStatus.EXPIRED }, { expiryDate: { lt: now } }],
        },
      }),
      this.prisma.stockBatch.count({
        where: {
          onHandQuantity: { gt: 0 },
          status: StockBatchStatus.ACTIVE,
          expiryDate: { gte: now, lte: new Date(now.getTime() + 30 * 86400000) },
        },
      }),
      this.prisma.stockBatch.count({
        where: {
          onHandQuantity: { gt: 0 },
          status: StockBatchStatus.ACTIVE,
          expiryDate: { gte: now, lte: new Date(now.getTime() + 60 * 86400000) },
        },
      }),
      this.prisma.stockBatch.count({
        where: {
          onHandQuantity: { gt: 0 },
          status: StockBatchStatus.ACTIVE,
          expiryDate: { gte: now, lte: new Date(now.getTime() + 90 * 86400000) },
        },
      }),
    ]);

    const result = createPaginatedResponse(rows, total, page, limit);
    return {
      ...result,
      alerts: {
        expired: expiredAlert,
        expiring30: exp30Alert,
        expiring60: exp60Alert,
        expiring90: exp90Alert,
      },
    };
  }

  async getBatchTraceability(batchId: string) {
    const batch = await this.prisma.stockBatch.findUnique({
      where: { id: batchId },
      include: {
        warehouse: true,
        variant: {
          select: {
            id: true,
            name: true,
            sku: true,
            product: { select: { id: true, name: true } },
          },
        },
        movements: {
          orderBy: [{ createdAt: 'desc' }],
          include: {
            createdBy: { select: { id: true, username: true } },
          },
        },
      },
    });
    if (!batch) throw new NotFoundException('Stock batch not found.');
    return batch;
  }

  async updateBatchStatus(batchId: string, dto: UpdateBatchStatusDto, userId: string) {
    const batch = await this.prisma.stockBatch.findUnique({
      where: { id: batchId },
      include: { variant: { select: { sku: true } } },
    });
    if (!batch) throw new NotFoundException('Stock batch not found.');

    // If transitioning to EXPIRED and batch still has on-hand sellable stock, move it cleanly to expiredStock
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM stock_batches WHERE id = ${batchId} FOR UPDATE`;
      const locked = await tx.stockBatch.findUnique({ where: { id: batchId } });
      if (!locked) throw new NotFoundException('Stock batch not found.');

      if (dto.status === StockBatchStatus.EXPIRED && locked.availableQuantity > 0) {
        const qtyToExpire = locked.availableQuantity;
        const wbRows = await tx.$queryRaw<
          { id: string; on_hand_quantity: number; reserved_quantity: number; expired_quantity: number }[]
        >`SELECT id, on_hand_quantity, reserved_quantity, expired_quantity FROM warehouse_stock_balances WHERE variant_id = ${locked.variantId} AND warehouse_id = ${locked.warehouseId} FOR UPDATE`;
        if (wbRows.length) {
          const wb = wbRows[0];
          const nextOnHand = Math.max(0, wb.on_hand_quantity - qtyToExpire);
          const nextAvail = nextOnHand - wb.reserved_quantity;
          await tx.warehouseStockBalance.update({
            where: { id: wb.id },
            data: {
              onHandQuantity: nextOnHand,
              availableQuantity: nextAvail,
              expiredQuantity: wb.expired_quantity + qtyToExpire,
            },
          });
          await this.inventoryService.syncGlobalVariantInventory(tx, locked.variantId);
          await tx.inventoryMovement.create({
            data: {
              referenceNumber: `EXP-${locked.batchNumber}`,
              variantId: locked.variantId,
              warehouseId: locked.warehouseId,
              batchId: locked.id,
              movementType: InventoryMovementType.EXPIRED,
              quantity: -qtyToExpire,
              previousQuantity: wb.on_hand_quantity,
              newQuantity: nextOnHand,
              balanceAfter: nextOnHand,
              referenceType: 'BATCH_EXPIRY',
              referenceId: locked.id,
              reason: dto.notes || `Batch ${locked.batchNumber} marked expired`,
              createdById: userId,
            },
          });
        }

        await tx.stockBatch.update({
          where: { id: batchId },
          data: {
            status: StockBatchStatus.EXPIRED,
            onHandQuantity: locked.onHandQuantity - qtyToExpire,
            availableQuantity: 0,
            expiredQuantity: locked.expiredQuantity + qtyToExpire,
            notes: dto.notes ?? locked.notes,
          },
        });
      } else {
        if (locked.status === StockBatchStatus.EXPIRED && dto.status === StockBatchStatus.ACTIVE) {
          throw new BadRequestException('Expired batches cannot be reverted to ACTIVE.');
        }
        await tx.stockBatch.update({
          where: { id: batchId },
          data: {
            status: dto.status,
            notes: dto.notes ?? locked.notes,
          },
        });
      }
    });

    await this.auditLogsService.log({
      userId,
      action: 'UPDATE_BATCH_STATUS',
      module: 'INVENTORY',
      recordId: batchId,
      newValues: { batchNumber: batch.batchNumber, status: dto.status },
    });

    return this.getBatchTraceability(batchId);
  }
}
