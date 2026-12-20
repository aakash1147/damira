import { BadRequestException } from '@nestjs/common';
import { ProductPriceType } from '@prisma/client';
import { ProductsService } from './products.service';

describe('ProductsService', () => {
  const categories = new Map([
    ['category-a', { id: 'category-a', parentId: null }],
    ['category-b', { id: 'category-b', parentId: 'category-a' }],
  ]);
  const prisma = {
    productCategory: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    product: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      count: jest.fn(),
    },
    productAttribute: {
      findMany: jest.fn(),
    },
    productVariant: {
      findUnique: jest.fn(),
    },
    $transaction: jest.fn(),
    productVariantPrice: {
      findMany: jest.fn(),
    },
  };
  const auditLogsService = { log: jest.fn() };
  let service: ProductsService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ProductsService(prisma as never, auditLogsService as never);
    prisma.productCategory.findUnique.mockImplementation(({ where }: { where: { id: string } }) =>
      Promise.resolve(categories.get(where.id) ?? null),
    );
  });

  it('rejects moving a category under one of its descendants', async () => {
    await expect(
      service.updateCategory('category-a', { parentId: 'category-b' }, 'user-1'),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.productCategory.update).not.toHaveBeenCalled();
  });

  it('returns active SKU details in product-list results for order selection', async () => {
    prisma.product.findMany.mockResolvedValue([
      {
        id: 'product-1',
        name: 'Fruit Powder',
        sku: 'FRUIT-POWDER',
        productCode: 'FRUIT-POWDER',
        category: { id: 'category-a', name: 'Powders' },
        _count: { variants: 1 },
        variants: [
          {
            id: 'variant-1',
            name: '100g Pack',
            sku: 'FRUIT-POWDER-100G',
            sellingPrice: 499,
            wholesalePrice: 350,
            taxRate: 5,
            taxInclusive: true,
            prices: [],
          },
        ],
      },
    ] as never);
    prisma.product.count.mockResolvedValue(1);

    const result = await service.findAll({ page: 1, limit: 10 });

    expect(result.data[0].variants).toEqual([
      {
        id: 'variant-1',
        name: '100g Pack',
        sku: 'FRUIT-POWDER-100G',
        sellingPrice: 499,
        wholesalePrice: 350,
        taxRate: 5,
        taxInclusive: true,
      },
    ]);
  });

  it('rejects a category as its own parent', async () => {
    await expect(
      service.updateCategory('category-a', { parentId: 'category-a' }, 'user-1'),
    ).rejects.toThrow('A category cannot be its own parent.');
    expect(prisma.productCategory.update).not.toHaveBeenCalled();
  });

  it('requires every required product attribute when creating a SKU', async () => {
    prisma.product.findUnique.mockResolvedValue({ id: 'product-1', isActive: true });
    prisma.productAttribute.findMany.mockResolvedValue([
      { id: 'attribute-required', isRequired: true },
      { id: 'attribute-optional', isRequired: false },
    ]);

    await expect(
      service.createVariant(
        'product-1',
        { name: 'Pack', sku: 'SKU-1', attributes: [] },
        'user-1',
      ),
    ).rejects.toThrow('Every required product attribute must be assigned to the SKU.');
  });

  it('resolves the most specific effective price for the requested quantity', async () => {
    prisma.productVariant.findUnique.mockResolvedValue({
      id: 'variant-1',
      mrp: 0,
      costPrice: 0,
      sellingPrice: 10,
      createdAt: new Date('2024-01-01T00:00:00Z'),
    });
    prisma.productVariantPrice.findMany.mockResolvedValue([
      {
        id: 'general',
        priceType: ProductPriceType.STANDARD,
        channelId: null,
        customerId: null,
        minQuantity: 1,
        maxQuantity: null,
        unitPrice: 100,
      },
      {
        id: 'channel',
        priceType: ProductPriceType.STANDARD,
        channelId: 'channel-1',
        customerId: null,
        minQuantity: 5,
        maxQuantity: null,
        unitPrice: 90,
      },
      {
        id: 'customer',
        priceType: ProductPriceType.STANDARD,
        channelId: null,
        customerId: 'customer-1',
        minQuantity: 5,
        maxQuantity: null,
        unitPrice: 80,
      },
    ]);

    await expect(
      service.getEffectivePrice('variant-1', {
        quantity: 10,
        channelId: 'channel-1',
        customerId: 'customer-1',
        priceType: ProductPriceType.STANDARD,
      }),
    ).resolves.toMatchObject({ id: 'customer', unitPrice: 80, source: 'configured' });
  });

  it('does not pass a null purchase cost to Prisma when updating a SKU', async () => {
    prisma.productVariant.findUnique.mockResolvedValue({
      id: 'variant-1',
      productId: 'product-1',
    });
    const update = jest.fn().mockResolvedValue({ id: 'variant-1' });
    prisma.$transaction.mockImplementation((callback: (tx: unknown) => Promise<unknown>) =>
      callback({ productVariant: { update } }),
    );

    await service.updateVariant('variant-1', { purchaseCost: null }, 'user-1');

    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ costPrice: undefined }),
      }),
    );
  });

  it('stores a blank barcode as null when updating a SKU', async () => {
    prisma.productVariant.findUnique.mockResolvedValue({
      id: 'variant-1',
      productId: 'product-1',
      sku: 'DAM-MANGO-50',
    });
    const update = jest.fn().mockResolvedValue({
      id: 'variant-1',
      sku: 'DAM-MANGO-50',
      isActive: true,
    });
    prisma.$transaction.mockImplementation((callback: (tx: unknown) => Promise<unknown>) =>
      callback({ productVariant: { update } }),
    );

    await service.updateVariant(
      'variant-1',
      { sku: 'DAM-MANGO-50', barcode: '' },
      'user-1',
    );

    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'variant-1' },
        data: expect.objectContaining({
          sku: 'DAM-MANGO-50',
          barcode: null,
        }),
      }),
    );
  });
});
