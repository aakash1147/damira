import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  Prisma,
  StockAdjustmentMode,
  StockCountStatus,
  StockEntryType,
} from '@prisma/client';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { createPaginatedResponse } from '../common/pagination/pagination.dto';
import { PrismaService } from '../database/prisma.service';
import {
  ApproveStockCountDto,
  CreateStockCountDto,
  SaveStockCountItemsDto,
} from './dto/inventory.dto';
import { InventoryService } from './inventory.service';

@Injectable()
export class StockCountService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly inventoryService: InventoryService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async listCounts(params: {
    page?: number;
    limit?: number;
    status?: StockCountStatus;
    warehouseId?: string;
    search?: string;
  }) {
    const page = Math.max(1, Number(params.page) || 1);
    const limit = Math.max(1, Math.min(100, Number(params.limit) || 20));
    const where: Prisma.StockCountWhereInput = {};
    if (params.status) where.status = params.status;
    if (params.warehouseId) where.warehouseId = params.warehouseId;
    if (params.search?.trim()) {
      const term = params.search.trim();
      where.OR = [
        { countNumber: { contains: term } },
        { title: { contains: term } },
      ];
    }

    const [rows, total] = await Promise.all([
      this.prisma.stockCount.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: [{ createdAt: 'desc' }],
        include: {
          warehouse: { select: { id: true, code: true, name: true } },
          category: { select: { id: true, name: true } },
          createdBy: { select: { id: true, username: true, employee: { select: { firstName: true, lastName: true } } } },
          approvedBy: { select: { id: true, username: true, employee: { select: { firstName: true, lastName: true } } } },
          _count: { select: { items: true } },
        },
      }),
      this.prisma.stockCount.count({ where }),
    ]);

    return createPaginatedResponse(rows, total, page, limit);
  }

  async getCount(id: string) {
    const count = await this.prisma.stockCount.findUnique({
      where: { id },
      include: {
        warehouse: true,
        category: true,
        createdBy: { select: { id: true, username: true, employee: { select: { firstName: true, lastName: true } } } },
        approvedBy: { select: { id: true, username: true, employee: { select: { firstName: true, lastName: true } } } },
        items: {
          orderBy: [{ variant: { product: { name: 'asc' } } }, { variant: { sku: 'asc' } }],
          include: {
            variant: {
              select: {
                id: true,
                name: true,
                sku: true,
                barcode: true,
                product: {
                  select: {
                    id: true,
                    name: true,
                    category: { select: { id: true, name: true } },
                  },
                },
              },
            },
          },
        },
      },
    });
    if (!count) throw new NotFoundException('Stock count session not found.');
    return count;
  }

  async createCount(dto: CreateStockCountDto, userId: string) {
    const warehouseId = await this.inventoryService.resolveWarehouseId(dto.warehouseId);
    const whereVariant: Prisma.ProductVariantWhereInput = {
      isActive: true,
      product: {
        isArchived: false,
        isActive: true,
        ...(dto.categoryId ? { categoryId: dto.categoryId } : {}),
      },
      ...(dto.variantIds?.length ? { id: { in: dto.variantIds } } : {}),
    };

    const variants = await this.prisma.productVariant.findMany({
      where: whereVariant,
      include: {
        warehouseBalances: { where: { warehouseId } },
        inventory: true,
      },
      orderBy: [{ product: { name: 'asc' } }, { sku: 'asc' }],
    });

    if (!variants.length) {
      throw new BadRequestException('No active product SKUs matched the selected stock count scope.');
    }

    const countNumber = await this.inventoryService.generateReferenceNumber('SC');
    const created = await this.prisma.stockCount.create({
      data: {
        countNumber,
        title: dto.title,
        warehouseId,
        categoryId: dto.categoryId || null,
        status: StockCountStatus.IN_PROGRESS,
        countDate: dto.countDate ? new Date(dto.countDate) : new Date(),
        notes: dto.notes || null,
        createdById: userId,
        items: {
          create: variants.map((v) => {
            const sysStock = v.warehouseBalances[0]?.onHandQuantity ?? v.inventory?.onHandStock ?? 0;
            return {
              variantId: v.id,
              systemStock: sysStock,
              countedStock: null,
              variance: 0,
            };
          }),
        },
      },
    });

    await this.auditLogsService.log({
      userId,
      action: 'CREATE_STOCK_COUNT',
      module: 'INVENTORY',
      recordId: created.id,
      newValues: { countNumber, itemCount: variants.length },
    });

    return this.getCount(created.id);
  }

  async saveCountItems(id: string, dto: SaveStockCountItemsDto, userId: string) {
    const count = await this.prisma.stockCount.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!count) throw new NotFoundException('Stock count session not found.');
    if (count.status === StockCountStatus.APPROVED || count.status === StockCountStatus.CANCELLED) {
      throw new BadRequestException(`Cannot edit a stock count in ${count.status} status.`);
    }

    const itemMap = new Map(count.items.map((i) => [i.variantId, i]));

    await this.prisma.$transaction(async (tx) => {
      for (const input of dto.items) {
        const existingItem = itemMap.get(input.variantId);
        if (!existingItem) continue;
        const variance =
          input.countedStock !== null && input.countedStock !== undefined
            ? input.countedStock - existingItem.systemStock
            : 0;
        await tx.stockCountItem.update({
          where: { id: existingItem.id },
          data: {
            countedStock: input.countedStock,
            variance,
            notes: input.notes ?? existingItem.notes,
          },
        });
      }

      if (dto.submit) {
        await tx.stockCount.update({
          where: { id },
          data: { status: StockCountStatus.SUBMITTED },
        });
      }
    });

    await this.auditLogsService.log({
      userId,
      action: dto.submit ? 'SUBMIT_STOCK_COUNT' : 'SAVE_STOCK_COUNT_LINES',
      module: 'INVENTORY',
      recordId: id,
    });

    return this.getCount(id);
  }

  async approveCount(id: string, dto: ApproveStockCountDto, userId: string) {
    const count = await this.prisma.stockCount.findUnique({
      where: { id },
      include: { items: true },
    });
    if (!count) throw new NotFoundException('Stock count session not found.');
    if (count.status === StockCountStatus.APPROVED) {
      throw new ConflictException('This stock count has already been approved and posted.');
    }
    if (count.status === StockCountStatus.CANCELLED) {
      throw new BadRequestException('Cancelled stock counts cannot be approved.');
    }

    const countedItems = count.items.filter(
      (i) => i.countedStock !== null && i.countedStock !== undefined,
    );
    if (!countedItems.length) {
      throw new BadRequestException('Please enter counted quantities for at least one SKU before approving.');
    }

    // Only rows with non-zero variance generate stock movements
    const varianceItems = countedItems.filter((i) => i.countedStock! - i.systemStock !== 0);

    let postedEntryId: string | null = null;
    if (varianceItems.length > 0) {
      const entry = await this.inventoryService.createStockEntry(
        {
          entryType: StockEntryType.STOCK_ADJUSTMENT,
          warehouseId: count.warehouseId,
          externalReference: count.countNumber,
          notes:
            dto.notes ||
            `Physical stock count reconciliation (${count.countNumber}: ${count.title})`,
          idempotencyKey: `STOCK-COUNT-APPROVE-${count.id}`,
          postImmediately: true,
          items: varianceItems.map((item) => ({
            variantId: item.variantId,
            adjustmentMode: StockAdjustmentMode.SET_ACTUAL,
            enteredQuantity: item.countedStock!,
            reason: `Physical Stock Count (${count.countNumber})`,
            notes: item.notes || undefined,
          })),
        },
        userId,
        true,
      );
      postedEntryId = entry.id;
    }

    await this.prisma.stockCount.update({
      where: { id },
      data: {
        status: StockCountStatus.APPROVED,
        approvedById: userId,
        approvedAt: new Date(),
        postedStockEntryId: postedEntryId,
      },
    });

    await this.auditLogsService.log({
      userId,
      action: 'APPROVE_STOCK_COUNT',
      module: 'INVENTORY',
      recordId: id,
      newValues: {
        countNumber: count.countNumber,
        varianceItemsCount: varianceItems.length,
        postedStockEntryId: postedEntryId,
      },
    });

    return this.getCount(id);
  }
}
