import { BadRequestException, ConflictException } from '@nestjs/common';
import { computeDirectUnitCost, InventoryService } from './inventory.service';

describe('InventoryService', () => {
  const prisma = {
    warehouse: {
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      findMany: jest.fn(),
      create: jest.fn(),
    },
    stockEntry: {
      findUnique: jest.fn(),
      count: jest.fn(),
    },
    product: {
      count: jest.fn(),
    },
    productVariant: {
      findMany: jest.fn(),
    },
    stockBatch: {
      count: jest.fn(),
    },
    $transaction: jest.fn(),
  };
  const auditLogsService = { log: jest.fn().mockResolvedValue(undefined) };
  let service: InventoryService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new InventoryService(prisma as never, auditLogsService as never);
  });

  it('computes consistent direct unit cost across all cost components', () => {
    expect(
      computeDirectUnitCost({
        costPrice: 50,
        manufacturingCost: 100,
        packagingCost: 20,
        labelCost: 10,
        otherCosts: 15,
      }),
    ).toBe(195);
  });

  it('rejects duplicate variant+batch lines inside a single stock entry', async () => {
    await expect(
      service.createStockEntry(
        {
          entryType: 'STOCK_ADJUSTMENT',
          postImmediately: false,
          items: [
            { variantId: 'v1', enteredQuantity: 10 },
            { variantId: 'v1', enteredQuantity: 20 },
          ],
        },
        'user-1',
        true,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('prevents posting if user lacks INVENTORY:POST_ENTRY permission', async () => {
    await expect(
      service.createStockEntry(
        {
          entryType: 'OPENING_STOCK',
          postImmediately: true,
          items: [{ variantId: 'v1', enteredQuantity: 10 }],
        },
        'user-1',
        false,
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('prevents warehouse transfer when source and destination match', async () => {
    await expect(
      service.transferBetweenWarehouses(
        {
          fromWarehouseId: 'wh-1',
          toWarehouseId: 'wh-1',
          items: [{ variantId: 'v1', quantity: 5 }],
        },
        'user-1',
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('prevents reversing a stock entry twice', async () => {
    prisma.$transaction.mockImplementation(async (cb: (tx: unknown) => Promise<unknown>) => {
      const tx = {
        $queryRaw: jest.fn().mockResolvedValue([{ id: 'se-1' }]),
        stockEntry: {
          findUnique: jest.fn().mockResolvedValue({
            id: 'se-1',
            status: 'REVERSED',
            movements: [],
          }),
        },
      };
      return cb(tx);
    });

    await expect(
      service.reverseStockEntry('se-1', 'Correction', 'user-1'),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('prevents reversing a stock entry with empty reason', async () => {
    await expect(
      service.reverseStockEntry('se-1', '   ', 'user-1'),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
