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
    },
    productAttribute: {
      findMany: jest.fn(),
    },
    productVariant: {
      findUnique: jest.fn(),
    },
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
});
