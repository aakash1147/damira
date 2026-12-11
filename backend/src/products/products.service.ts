import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, ProductPriceType } from '@prisma/client';
import * as ExcelJS from 'exceljs';
import { PrismaService } from '../database/prisma.service';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { createPaginatedResponse } from '../common/pagination/pagination.dto';
import {
  CreateProductAttributeDto,
  CreateProductCategoryDto,
  CreateProductDto,
  CreateProductVariantDto,
  CreateProductVariantPriceDto,
  ProductQueryDto,
  UpdateActiveStatusDto,
  UpdateProductCategoryDto,
  UpdateProductDto,
  UpdateProductVariantDto,
} from './dto/product.dto';

const publicPriceTypes = [
  ProductPriceType.STANDARD,
  ProductPriceType.WHOLESALE,
  ProductPriceType.DISTRIBUTOR,
  ProductPriceType.BULK,
  ProductPriceType.CHANNEL,
];

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLogsService: AuditLogsService,
  ) {}

  async getSummary() {
    const now = new Date();
    const [totalProducts, activeProducts, inactiveProducts, archivedProducts, totalSkus, lowStockProducts, outOfStockProducts, products] =
      await Promise.all([
        this.prisma.product.count({ where: { isArchived: false } }),
        this.prisma.product.count({ where: { isArchived: false, isActive: true } }),
        this.prisma.product.count({ where: { isArchived: false, isActive: false } }),
        this.prisma.product.count({ where: { isArchived: true } }),
        this.prisma.productVariant.count(),
        this.prisma.productVariantInventory.findMany({
          where: { stockTrackingEnabled: true },
          select: { availableStock: true, reorderLevel: true },
        }),
        this.prisma.productVariantInventory.count({
          where: { stockTrackingEnabled: true, availableStock: { lte: 0 } },
        }),
        this.prisma.product.findMany({
          select: {
            variants: {
              where: { isActive: true },
              select: {
                sellingPrice: true,
                prices: {
                  where: {
                    priceType: { in: publicPriceTypes },
                    customerId: null,
                    channelId: null,
                    effectiveFrom: { lte: now },
                    OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
                  },
                  select: { unitPrice: true },
                },
              },
            },
          },
        }),
      ]);

    const lowStockCount = lowStockProducts.filter(
      (inventory) => inventory.availableStock > 0 && inventory.availableStock <= inventory.reorderLevel,
    ).length;

    const productsWithoutPricing = products.filter(
      (product) =>
        !product.variants.some(
          (variant) =>
            variant.sellingPrice > 0 ||
            variant.prices.some((price) => price.unitPrice > 0),
        ),
    ).length;

    return {
      totalProducts,
      activeProducts,
      inactiveProducts,
      draftProducts: 0,
      archivedProducts,
      totalSkus,
      productsWithoutPricing,
      lowStockProducts: lowStockCount,
      outOfStockProducts,
      inventoryTracked: true,
    };
  }

  async findCategories(includeInactive = true) {
    return this.prisma.productCategory.findMany({
      where: includeInactive ? undefined : { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }],
      include: {
        parent: { select: { id: true, name: true, code: true } },
        _count: { select: { products: true, children: true } },
      },
    });
  }

  async getSalesChannels() {
    return this.prisma.salesChannel.findMany({
      where: { isActive: true },
      select: { id: true, name: true, code: true },
      orderBy: { name: 'asc' },
    });
  }

  async createCategory(dto: CreateProductCategoryDto, userId: string) {
    if (dto.parentId) await this.ensureCategoryExists(dto.parentId);

    try {
      const category = await this.prisma.productCategory.create({
        data: {
          name: dto.name,
          code: dto.code,
          description: dto.description || null,
          imageUrl: dto.imageUrl || null,
          parentId: dto.parentId || null,
          sortOrder: dto.sortOrder ?? 0,
        },
      });
      await this.auditLogsService.log({
        userId,
        action: 'CREATE',
        module: 'PRODUCTS',
        recordId: category.id,
        newValues: { name: category.name, code: category.code, parentId: category.parentId },
      });
      return category;
    } catch (error) {
      this.throwUniqueConflict(error, 'A category with this name or code already exists.');
    }
  }

  async updateCategory(id: string, dto: UpdateProductCategoryDto, userId: string) {
    await this.ensureCategoryExists(id);
    if (dto.parentId !== undefined) {
      if (dto.parentId === id) throw new BadRequestException('A category cannot be its own parent.');
      if (dto.parentId) await this.ensureNoCategoryCycle(id, dto.parentId);
    }

    try {
      const category = await this.prisma.productCategory.update({
        where: { id },
        data: {
          name: dto.name,
          code: dto.code,
          description: dto.description,
          imageUrl: dto.imageUrl,
          parentId: dto.parentId,
          sortOrder: dto.sortOrder,
        },
      });
      await this.auditLogsService.log({
        userId,
        action: 'UPDATE',
        module: 'PRODUCTS',
        recordId: id,
        newValues: dto,
      });
      return category;
    } catch (error) {
      this.throwUniqueConflict(error, 'A category with this name or code already exists.');
    }
  }

  async setCategoryStatus(id: string, dto: UpdateActiveStatusDto, userId: string) {
    await this.ensureCategoryExists(id);
    const category = await this.prisma.productCategory.update({
      where: { id },
      data: { isActive: dto.isActive },
    });
    await this.auditLogsService.log({
      userId,
      action: dto.isActive ? 'ACTIVATE' : 'DEACTIVATE',
      module: 'PRODUCTS',
      recordId: id,
      newValues: { isActive: dto.isActive },
    });
    return category;
  }

  async findAll(query: ProductQueryDto) {
    const where: Prisma.ProductWhereInput = {};
    if (query.categoryId) where.categoryId = query.categoryId;
    if (query.brand) where.brand = { contains: query.brand.trim() };
    if (query.status === 'ARCHIVED') {
      where.isArchived = true;
    } else {
      where.isArchived = false;
      if (query.status) where.isActive = query.status === 'ACTIVE';
    }
    if (query.stock === 'OUT_OF_STOCK') {
      where.variants = { some: { inventory: { is: { stockTrackingEnabled: true, availableStock: { lte: 0 } } } } };
    } else if (query.stock === 'LOW_STOCK') {
      where.variants = {
        some: {
          inventory: { is: { stockTrackingEnabled: true, availableStock: { gt: 0 } } },
        },
      };
    } else if (query.stock === 'IN_STOCK') {
      where.variants = { some: { inventory: { is: { availableStock: { gt: 0 } } } } };
    }

    const search = query.search?.trim();
    if (search) {
      where.OR = [
        { name: { contains: search } },
        { sku: { contains: search } },
        { productCode: { contains: search } },
        { brand: { contains: search } },
        { variants: { some: { sku: { contains: search } } } },
        { variants: { some: { barcode: { contains: search } } } },
      ];
    }

    const sortOrder = query.sortOrder === 'asc' ? 'asc' : 'desc';
    const orderBy: Prisma.ProductOrderByWithRelationInput[] =
      query.sortBy === 'name'
        ? [{ name: sortOrder }, { id: 'asc' }]
        : [{ createdAt: sortOrder }, { id: 'asc' }];
    const now = new Date();

    const [products, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        skip: (query.page - 1) * query.limit,
        take: query.limit,
        orderBy,
        include: {
          category: { select: { id: true, name: true } },
          _count: { select: { variants: true } },
          variants: {
            where: { isActive: true },
            select: {
              id: true,
              name: true,
              sku: true,
              sellingPrice: true,
              wholesalePrice: true,
              taxRate: true,
              taxInclusive: true,
              reorderLevel: true,
              inventory: {
                select: {
                  availableStock: true,
                  reservedStock: true,
                  damagedStock: true,
                  reorderLevel: true,
                  stockTrackingEnabled: true,
                  warehouseLocation: true,
                },
              },
              prices: {
                where: {
                  priceType: { in: publicPriceTypes },
                  customerId: null,
                  channelId: null,
                  effectiveFrom: { lte: now },
                  OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
                },
                select: { unitPrice: true, minQuantity: true, maxQuantity: true },
                orderBy: { minQuantity: 'desc' },
              },
            },
          },
        },
      }),
      this.prisma.product.count({ where }),
    ]);

    const data = products.map((product) => {
      const prices = product.variants
        .map((variant) => {
          const tier = variant.prices.find(
            (price) =>
              price.minQuantity <= 1 &&
              (price.maxQuantity === null || price.maxQuantity >= 1),
          );
          return tier?.unitPrice ?? variant.sellingPrice;
        })
        .filter((price) => price > 0);

      const { variants, ...productRow } = product;
      const variantOptions = variants.map((variant) => ({
        id: variant.id,
        name: variant.name,
        sku: variant.sku,
        sellingPrice: variant.sellingPrice,
        wholesalePrice: variant.wholesalePrice ?? 0,
        taxRate: variant.taxRate ?? 0,
        taxInclusive: variant.taxInclusive ?? false,
        availableStock: variant.inventory?.stockTrackingEnabled
          ? variant.inventory.availableStock
          : null,
        stockTrackingEnabled: variant.inventory?.stockTrackingEnabled ?? false,
      }));
      const availableStock = product.variants.reduce(
        (sum, variant) => sum + (variant.inventory?.availableStock ?? 0),
        0,
      );
      const stockStatus =
        availableStock <= 0
          ? 'OUT_OF_STOCK'
          : product.variants.some(
              (variant) =>
                variant.inventory?.stockTrackingEnabled &&
                availableStock > 0 &&
                availableStock <= (variant.inventory.reorderLevel ?? variant.reorderLevel),
            )
            ? 'LOW_STOCK'
            : 'IN_STOCK';
      return {
        ...productRow,
        variants: variantOptions,
        productCode: product.productCode || product.sku,
        totalSkus: product._count.variants,
        availableStock,
        stockStatus,
        priceRange:
          prices.length > 0
            ? { min: Math.min(...prices), max: Math.max(...prices) }
            : null,
      };
    });

    return createPaginatedResponse(data, total, query.page, query.limit);
  }

  async findById(id: string) {
    const product = await this.prisma.product.findUnique({
      where: { id },
      include: {
        category: { select: { id: true, name: true, code: true } },
        attributes: { orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] },
        media: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] },
        variants: {
          orderBy: [{ createdAt: 'asc' }, { name: 'asc' }],
          include: {
            attributeValues: { include: { attribute: true } },
            media: { orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }] },
            inventory: true,
            movements: { orderBy: [{ createdAt: 'desc' }, { id: 'desc' }] },
            channelListings: true,
          },
        },
      },
    });
    if (!product) throw new NotFoundException('Product not found.');

    const { costPrice, ...safeProduct } = product;
    return {
      ...safeProduct,
      productCode: product.productCode || product.sku,
      variants: product.variants.map(({ costPrice: _costPrice, ...variant }) => variant),
    };
  }

  async create(dto: CreateProductDto, userId: string) {
    await this.ensureActiveCategory(dto.categoryId);
    const code = dto.productCode.trim().toUpperCase();
    const existing = await this.prisma.product.findFirst({
      where: { OR: [{ sku: code }, { productCode: code }] },
      select: { id: true },
    });
    if (existing) throw new ConflictException('A product with this code already exists.');

    try {
      const product = await this.prisma.$transaction(async (tx) => {
        const created = await tx.product.create({
          data: {
          categoryId: dto.categoryId,
          name: dto.name,
          sku: code,
          productCode: code,
          slug: dto.slug?.trim().toLowerCase() || null,
          shortDescription: dto.shortDescription || null,
          description: dto.description || null,
          brand: dto.brand || null,
          productType: dto.productType || null,
          hsnCode: dto.hsnCode || null,
          imageUrl: dto.imageUrl || null,
          ingredients: dto.ingredients || null,
          foodType: dto.foodType || null,
          storageInstructions: dto.storageInstructions || null,
          shelfLifeDays: dto.shelfLifeDays ?? null,
          countryOfOrigin: dto.countryOfOrigin || null,
          manufacturer: dto.manufacturer || null,
          fssaiLicenseRef: dto.fssaiLicenseRef || null,
          allergenInformation: dto.allergenInformation || null,
          nutritionalInformation: dto.nutritionalInformation || null,
          dietaryInformation: dto.dietaryInformation || null,
          internalNotes: dto.internalNotes || null,
          packerName: dto.packerName || null,
          packerAddress: dto.packerAddress || null,
          batchTrackingEnabled: dto.batchTrackingEnabled ?? false,
          manufacturingDateTracking: dto.manufacturingDateTracking ?? false,
          expiryDateTracking: dto.expiryDateTracking ?? false,
          bestBeforeInformation: dto.bestBeforeInformation || null,
          isActive: dto.isActive ?? true,
          },
        });

        for (const variantDto of dto.variants || []) {
          const variant = await tx.productVariant.create({
            data: {
              productId: created.id,
              name: variantDto.name,
              sku: variantDto.sku.trim().toUpperCase(),
              barcode: variantDto.barcode || null,
              netQuantity: variantDto.netQuantity ?? null,
              quantityUnit: variantDto.quantityUnit?.trim() || 'g',
              weightGrams: variantDto.weightGrams ?? null,
              weightUnit: variantDto.quantityUnit?.trim() || 'g',
              mrp: variantDto.mrp ?? 0,
              sellingPrice: variantDto.sellingPrice ?? 0,
              wholesalePrice: variantDto.wholesalePrice ?? 0,
              costPrice: variantDto.purchaseCost ?? 0,
              manufacturingCost: variantDto.manufacturingCost ?? 0,
              packagingCost: variantDto.packagingCost ?? 0,
              labelCost: variantDto.labelCost ?? 0,
              otherCosts: variantDto.otherCosts ?? 0,
              discount: variantDto.discount ?? 0,
              taxRate: variantDto.taxRate ?? null,
              taxInclusive: variantDto.taxInclusive ?? false,
              openingStock: variantDto.openingStock ?? 0,
              reorderLevel: variantDto.reorderLevel ?? 0,
              warehouseLocation: variantDto.warehouseLocation || null,
              stockTrackingEnabled: variantDto.stockTrackingEnabled ?? true,
              isActive: variantDto.isActive ?? true,
            },
          });

          const openingStock = variantDto.openingStock ?? 0;
          await tx.productVariantInventory.create({
            data: {
              variantId: variant.id,
              onHandStock: openingStock,
              availableStock: openingStock,
              reservedStock: 0,
              damagedStock: 0,
              expiredStock: 0,
              reorderLevel: variantDto.reorderLevel ?? 0,
              warehouseLocation: variantDto.warehouseLocation || null,
              stockTrackingEnabled: variantDto.stockTrackingEnabled ?? true,
            },
          });
          const defaultWarehouse = tx.warehouse
            ? await tx.warehouse.findFirst({ where: { isDefault: true, isActive: true } })
            : null;
          if (defaultWarehouse && tx.warehouseStockBalance) {
            await tx.warehouseStockBalance.create({
              data: {
                variantId: variant.id,
                warehouseId: defaultWarehouse.id,
                onHandQuantity: openingStock,
                reservedQuantity: 0,
                availableQuantity: openingStock,
                damagedQuantity: 0,
                expiredQuantity: 0,
                reorderLevel: variantDto.reorderLevel ?? 0,
              },
            });
          }
          if (openingStock > 0) {
            await tx.inventoryMovement.create({
              data: {
                referenceNumber: `OPEN-${variant.sku}`,
                variantId: variant.id,
                warehouseId: defaultWarehouse?.id || null,
                movementType: 'OPENING_STOCK',
                quantity: openingStock,
                previousQuantity: 0,
                newQuantity: openingStock,
                balanceAfter: openingStock,
                referenceType: 'PRODUCT',
                referenceId: created.id,
                reason: 'Opening stock created with product',
                createdById: userId,
              },
            });
          }
        }
        return created;
      });
      await this.auditLogsService.log({
        userId,
        action: 'CREATE',
        module: 'PRODUCTS',
        recordId: product.id,
        newValues: { name: product.name, productCode: code, categoryId: product.categoryId },
      });
      return this.findById(product.id);
    } catch (error) {
      this.throwUniqueConflict(error, 'A product with this code already exists.');
    }
  }

  async update(id: string, dto: UpdateProductDto, userId: string) {
    const current = await this.prisma.product.findUnique({ where: { id } });
    if (!current) throw new NotFoundException('Product not found.');
    if (dto.categoryId) await this.ensureActiveCategory(dto.categoryId);

    const data: Prisma.ProductUncheckedUpdateInput = {
      name: dto.name,
      categoryId: dto.categoryId,
      productCode: dto.productCode?.trim().toUpperCase(),
      shortDescription: dto.shortDescription,
      description: dto.description,
      brand: dto.brand,
      productType: dto.productType,
      hsnCode: dto.hsnCode,
      imageUrl: dto.imageUrl,
      ingredients: dto.ingredients,
      foodType: dto.foodType,
      storageInstructions: dto.storageInstructions,
      shelfLifeDays: dto.shelfLifeDays,
      countryOfOrigin: dto.countryOfOrigin,
      manufacturer: dto.manufacturer,
      fssaiLicenseRef: dto.fssaiLicenseRef,
      allergenInformation: dto.allergenInformation,
      nutritionalInformation: dto.nutritionalInformation,
      dietaryInformation: dto.dietaryInformation,
      internalNotes: dto.internalNotes,
      slug: dto.slug?.trim().toLowerCase(),
      packerName: dto.packerName,
      packerAddress: dto.packerAddress,
      batchTrackingEnabled: dto.batchTrackingEnabled,
      manufacturingDateTracking: dto.manufacturingDateTracking,
      expiryDateTracking: dto.expiryDateTracking,
      bestBeforeInformation: dto.bestBeforeInformation,
    };
    if (dto.productCode !== undefined) data.sku = dto.productCode.trim().toUpperCase();

    try {
      await this.prisma.product.update({ where: { id }, data });
    } catch (error) {
      this.throwUniqueConflict(error, 'A product with this code already exists.');
    }

    await this.auditLogsService.log({
      userId,
      action: 'UPDATE',
      module: 'PRODUCTS',
      recordId: id,
      newValues: { name: dto.name, productCode: dto.productCode, categoryId: dto.categoryId },
    });
    return this.findById(id);
  }

  async setProductStatus(id: string, dto: UpdateActiveStatusDto, userId: string) {
    await this.ensureProductExists(id);
    const product = await this.prisma.product.update({
      where: { id },
      data: {
        isActive: dto.isActive,
        isArchived: dto.isActive ? false : undefined,
      },
    });
    await this.auditLogsService.log({
      userId,
      action: dto.isActive ? 'ACTIVATE' : 'DEACTIVATE',
      module: 'PRODUCTS',
      recordId: id,
      newValues: { isActive: dto.isActive },
    });
    return product;
  }

  async archive(id: string, userId: string) {
    await this.ensureProductExists(id);
    const product = await this.prisma.product.update({
      where: { id },
      data: { isActive: false, isArchived: true },
    });
    await this.auditLogsService.log({
      userId,
      action: 'ARCHIVE',
      module: 'PRODUCTS',
      recordId: id,
      newValues: { isActive: false, isArchived: true },
    });
    return product;
  }

  async duplicate(id: string, userId: string) {
    const source = await this.prisma.product.findUnique({
      where: { id },
      include: { variants: true },
    });
    if (!source) throw new NotFoundException('Product not found.');

    const suffix = Date.now().toString().slice(-6);
    const productCode = `${source.productCode || source.sku}-COPY-${suffix}`;
    const slug = source.slug ? `${source.slug}-copy-${suffix}` : null;

    try {
      const duplicateProduct = await this.prisma.$transaction(async (tx) => {
        const created = await tx.product.create({
          data: {
            categoryId: source.categoryId,
            name: `${source.name} (Copy)`,
            sku: productCode,
            productCode,
            slug,
            shortDescription: source.shortDescription,
            description: source.description,
            brand: source.brand,
            productType: source.productType,
            hsnCode: source.hsnCode,
            imageUrl: source.imageUrl,
            ingredients: source.ingredients,
            foodType: source.foodType,
            storageInstructions: source.storageInstructions,
            shelfLifeDays: source.shelfLifeDays,
            countryOfOrigin: source.countryOfOrigin,
            manufacturer: source.manufacturer,
            fssaiLicenseRef: source.fssaiLicenseRef,
            allergenInformation: source.allergenInformation,
            nutritionalInformation: source.nutritionalInformation,
            dietaryInformation: source.dietaryInformation,
            internalNotes: source.internalNotes,
            packerName: source.packerName,
            packerAddress: source.packerAddress,
            batchTrackingEnabled: source.batchTrackingEnabled,
            manufacturingDateTracking: source.manufacturingDateTracking,
            expiryDateTracking: source.expiryDateTracking,
            bestBeforeInformation: source.bestBeforeInformation,
            isActive: false,
            isArchived: false,
          },
        });

        for (const variant of source.variants) {
          const duplicateVariant = await tx.productVariant.create({
            data: {
              productId: created.id,
              name: variant.name,
              sku: `${variant.sku}-COPY-${suffix}`,
              barcode: null,
              netQuantity: variant.netQuantity,
              quantityUnit: variant.quantityUnit,
              weightGrams: variant.weightGrams,
              weightUnit: variant.weightUnit,
              taxRate: variant.taxRate,
              taxInclusive: variant.taxInclusive,
              mrp: variant.mrp,
              sellingPrice: variant.sellingPrice,
              wholesalePrice: variant.wholesalePrice,
              minimumBulkQuantity: variant.minimumBulkQuantity,
              costPrice: variant.costPrice,
              manufacturingCost: variant.manufacturingCost,
              packagingCost: variant.packagingCost,
              labelCost: variant.labelCost,
              otherCosts: variant.otherCosts,
              discount: variant.discount,
              openingStock: 0,
              reorderLevel: variant.reorderLevel,
              warehouseLocation: variant.warehouseLocation,
              stockTrackingEnabled: variant.stockTrackingEnabled,
              isActive: variant.isActive,
            },
          });

          await tx.productVariantInventory.create({
            data: {
              variantId: duplicateVariant.id,
              onHandStock: 0,
              availableStock: 0,
              reservedStock: 0,
              damagedStock: 0,
              expiredStock: 0,
              reorderLevel: variant.reorderLevel,
              warehouseLocation: variant.warehouseLocation,
              stockTrackingEnabled: variant.stockTrackingEnabled,
            },
          });
          const defaultWarehouse = tx.warehouse
            ? await tx.warehouse.findFirst({ where: { isDefault: true, isActive: true } })
            : null;
          if (defaultWarehouse && tx.warehouseStockBalance) {
            await tx.warehouseStockBalance.create({
              data: {
                variantId: duplicateVariant.id,
                warehouseId: defaultWarehouse.id,
                onHandQuantity: 0,
                reservedQuantity: 0,
                availableQuantity: 0,
                damagedQuantity: 0,
                expiredQuantity: 0,
                reorderLevel: variant.reorderLevel,
              },
            });
          }
        }
        return created;
      });

      await this.auditLogsService.log({
        userId,
        action: 'DUPLICATE',
        module: 'PRODUCTS',
        recordId: duplicateProduct.id,
        newValues: { duplicatedFrom: id, name: duplicateProduct.name },
      });
      return this.findById(duplicateProduct.id);
    } catch (error) {
      this.throwUniqueConflict(error, 'Could not duplicate the product because a generated code or SKU already exists.');
      throw error;
    }
  }

  async createAttribute(productId: string, dto: CreateProductAttributeDto, userId: string) {
    await this.ensureProductExists(productId);
    try {
      const attribute = await this.prisma.productAttribute.create({
        data: {
          productId,
          name: dto.name,
          code: dto.code.trim().toUpperCase(),
          isRequired: dto.isRequired ?? false,
          sortOrder: dto.sortOrder ?? 0,
        },
      });
      await this.auditLogsService.log({
        userId,
        action: 'CREATE_ATTRIBUTE',
        module: 'PRODUCTS',
        recordId: productId,
        newValues: { attributeId: attribute.id, code: attribute.code },
      });
      return attribute;
    } catch (error) {
      this.throwUniqueConflict(error, 'An attribute with this code already exists for the product.');
    }
  }

  async createVariant(productId: string, dto: CreateProductVariantDto, userId: string) {
    const product = await this.ensureProductExists(productId);
    if (!product.isActive) throw new BadRequestException('Cannot add a SKU to an inactive product.');
    await this.validateAttributeValues(productId, dto.attributes || []);
    try {
      const variant = await this.prisma.$transaction(async (tx) => {
        const created = await tx.productVariant.create({
          data: {
          productId,
          name: dto.name,
          sku: dto.sku.trim().toUpperCase(),
          barcode: dto.barcode || null,
          netQuantity: dto.netQuantity ?? null,
          quantityUnit: dto.quantityUnit?.trim() || 'g',
          weightGrams: dto.weightGrams ?? null,
          weightUnit: dto.weightUnit?.trim() || 'g',
          taxRate: dto.taxRate ?? null,
          taxInclusive: dto.taxInclusive ?? false,
          mrp: dto.mrp ?? 0,
          sellingPrice: dto.sellingPrice ?? 0,
          wholesalePrice: dto.wholesalePrice ?? 0,
          minimumBulkQuantity: dto.minimumBulkQuantity ?? 1,
          costPrice: dto.purchaseCost ?? 0,
          manufacturingCost: dto.manufacturingCost ?? 0,
          packagingCost: dto.packagingCost ?? 0,
          labelCost: dto.labelCost ?? 0,
          otherCosts: dto.otherCosts ?? 0,
          discount: dto.discount ?? 0,
          openingStock: dto.openingStock ?? 0,
          reorderLevel: dto.reorderLevel ?? 0,
          warehouseLocation: dto.warehouseLocation || null,
          stockTrackingEnabled: dto.stockTrackingEnabled ?? true,
          isActive: dto.isActive ?? true,
          ...(dto.attributes?.length
            ? {
                attributeValues: {
                  create: dto.attributes.map((attribute) => ({
                    attributeId: attribute.attributeId,
                    value: attribute.value.trim(),
                  })),
                },
              }
            : {}),
          },
          include: { attributeValues: { include: { attribute: true } } },
        });

        await tx.productVariantInventory.create({
          data: {
            variantId: created.id,
            onHandStock: dto.openingStock ?? 0,
            availableStock: dto.openingStock ?? 0,
            reservedStock: 0,
            damagedStock: 0,
            expiredStock: 0,
            reorderLevel: dto.reorderLevel ?? 0,
            warehouseLocation: dto.warehouseLocation || null,
            stockTrackingEnabled: dto.stockTrackingEnabled ?? true,
          },
        });
        const defaultWarehouse = tx.warehouse
          ? await tx.warehouse.findFirst({ where: { isDefault: true, isActive: true } })
          : null;
        if (defaultWarehouse && tx.warehouseStockBalance) {
          await tx.warehouseStockBalance.create({
            data: {
              variantId: created.id,
              warehouseId: defaultWarehouse.id,
              onHandQuantity: dto.openingStock ?? 0,
              reservedQuantity: 0,
              availableQuantity: dto.openingStock ?? 0,
              damagedQuantity: 0,
              expiredQuantity: 0,
              reorderLevel: dto.reorderLevel ?? 0,
            },
          });
        }
        if ((dto.openingStock ?? 0) > 0) {
          await tx.inventoryMovement.create({
            data: {
              referenceNumber: `OPEN-${created.sku}`,
              variantId: created.id,
              warehouseId: defaultWarehouse?.id || null,
              movementType: 'OPENING_STOCK',
              quantity: dto.openingStock!,
              previousQuantity: 0,
              newQuantity: dto.openingStock!,
              balanceAfter: dto.openingStock!,
              referenceType: 'PRODUCT_VARIANT',
              referenceId: created.id,
              reason: 'Opening stock',
              createdById: userId,
            },
          });
        }
        return created;
      });
      await this.auditLogsService.log({
        userId,
        action: 'CREATE_VARIANT',
        module: 'PRODUCTS',
        recordId: variant.id,
        newValues: { productId, sku: variant.sku, name: variant.name },
      });
      return variant;
    } catch (error) {
      this.throwUniqueConflict(error, 'A SKU code or barcode already exists.');
    }
  }

  async updateVariant(id: string, dto: UpdateProductVariantDto, userId: string) {
    const variant = await this.prisma.productVariant.findUnique({ where: { id } });
    if (!variant) throw new NotFoundException('Product SKU not found.');
    if (dto.attributes) await this.validateAttributeValues(variant.productId, dto.attributes);

    try {
      const updated = await this.prisma.$transaction(async (tx) => {
        if (dto.attributes) {
          await tx.productVariantAttributeValue.deleteMany({ where: { variantId: id } });
          if (dto.attributes.length > 0) {
            await tx.productVariantAttributeValue.createMany({
              data: dto.attributes.map((attribute) => ({
                variantId: id,
                attributeId: attribute.attributeId,
                value: attribute.value.trim(),
              })),
            });
          }
        }
        const updatedVariant = await tx.productVariant.update({
          where: { id },
          data: {
            name: dto.name,
            sku: dto.sku?.trim().toUpperCase(),
            barcode: dto.barcode,
            weightGrams: dto.weightGrams,
            weightUnit: dto.weightUnit?.trim(),
            taxRate: dto.taxRate,
            taxInclusive: dto.taxInclusive,
            netQuantity: dto.netQuantity,
            quantityUnit: dto.quantityUnit?.trim(),
            mrp: dto.mrp,
            sellingPrice: dto.sellingPrice,
            wholesalePrice: dto.wholesalePrice,
            costPrice: dto.purchaseCost ?? undefined,
            manufacturingCost: dto.manufacturingCost,
            packagingCost: dto.packagingCost,
            labelCost: dto.labelCost,
            otherCosts: dto.otherCosts,
            discount: dto.discount,
            reorderLevel: dto.reorderLevel,
            warehouseLocation: dto.warehouseLocation,
            stockTrackingEnabled: dto.stockTrackingEnabled,
            isActive: dto.isActive,
          },
          include: { attributeValues: { include: { attribute: true } } },
        });
        if (dto.reorderLevel !== undefined || dto.warehouseLocation !== undefined || dto.stockTrackingEnabled !== undefined) {
          await tx.productVariantInventory.upsert({
            where: { variantId: id },
            create: {
              variantId: id,
              onHandStock: 0,
              availableStock: 0,
              reorderLevel: dto.reorderLevel ?? 0,
              warehouseLocation: dto.warehouseLocation ?? null,
              stockTrackingEnabled: dto.stockTrackingEnabled ?? true,
            },
            update: {
              reorderLevel: dto.reorderLevel,
              warehouseLocation: dto.warehouseLocation,
              stockTrackingEnabled: dto.stockTrackingEnabled,
            },
          });
          if (dto.reorderLevel !== undefined && tx.warehouseStockBalance) {
            await tx.warehouseStockBalance.updateMany({
              where: { variantId: id },
              data: { reorderLevel: dto.reorderLevel },
            });
          }
        }
        return updatedVariant;
      });
      await this.auditLogsService.log({
        userId,
        action: 'UPDATE_VARIANT',
        module: 'PRODUCTS',
        recordId: id,
        newValues: { sku: updated.sku, name: updated.name, isActive: updated.isActive },
      });
      return updated;
    } catch (error) {
      this.throwUniqueConflict(error, 'A SKU code or barcode already exists.');
    }
  }

  async setVariantStatus(id: string, dto: UpdateActiveStatusDto, userId: string) {
    const variant = await this.prisma.productVariant.findUnique({ where: { id } });
    if (!variant) throw new NotFoundException('Product SKU not found.');
    const updated = await this.prisma.productVariant.update({
      where: { id },
      data: { isActive: dto.isActive },
    });
    await this.auditLogsService.log({
      userId,
      action: dto.isActive ? 'ACTIVATE_VARIANT' : 'DEACTIVATE_VARIANT',
      module: 'PRODUCTS',
      recordId: id,
      newValues: { isActive: dto.isActive },
    });
    return updated;
  }

  async getPriceHistory(variantId: string) {
    await this.ensureVariantExists(variantId);
    return this.prisma.productVariantPrice.findMany({
      where: { variantId },
      orderBy: [{ effectiveFrom: 'desc' }, { createdAt: 'desc' }],
      include: {
        channel: { select: { id: true, name: true, code: true } },
        customer: {
          select: { id: true, customerCode: true, companyName: true, firstName: true, lastName: true },
        },
        createdBy: {
          select: { id: true, username: true, employee: { select: { firstName: true, lastName: true } } },
        },
      },
    });
  }

  async createPrice(variantId: string, dto: CreateProductVariantPriceDto, userId: string) {
    await this.ensureVariantExists(variantId);
    if (dto.priceType === ProductPriceType.CHANNEL && !dto.channelId) {
      throw new BadRequestException('A sales channel is required for a channel-specific price.');
    }
    if (dto.maxQuantity !== undefined && dto.maxQuantity !== null && dto.maxQuantity < dto.minQuantity) {
      throw new BadRequestException('Maximum quantity must be greater than or equal to minimum quantity.');
    }

    const effectiveFrom = dto.effectiveFrom ? new Date(dto.effectiveFrom) : new Date();
    const effectiveTo = dto.effectiveTo ? new Date(dto.effectiveTo) : null;
    if (effectiveTo && effectiveTo <= effectiveFrom) {
      throw new BadRequestException('Price effective-to must be later than effective-from.');
    }

    const price = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.productVariantPrice.findMany({
        where: {
          variantId,
          priceType: dto.priceType,
          channelId: dto.channelId || null,
          customerId: dto.customerId || null,
        },
      });
      const overlaps = existing.filter((row) => {
        const quantityOverlap =
          row.minQuantity <= (dto.maxQuantity ?? Number.POSITIVE_INFINITY) &&
          (row.maxQuantity === null || row.maxQuantity >= dto.minQuantity);
        const dateOverlap =
          row.effectiveFrom < (effectiveTo ?? new Date(8640000000000000)) &&
          (row.effectiveTo === null || effectiveFrom < row.effectiveTo);
        return quantityOverlap && dateOverlap;
      });

      for (const row of overlaps) {
        const sameTier =
          row.minQuantity === dto.minQuantity &&
          row.maxQuantity === (dto.maxQuantity ?? null);
        if (sameTier && row.effectiveTo === null && effectiveFrom > row.effectiveFrom) {
          await tx.productVariantPrice.update({
            where: { id: row.id },
            data: { effectiveTo: effectiveFrom },
          });
        } else {
          throw new ConflictException('This price overlaps an existing quantity tier and effective period.');
        }
      }

      return tx.productVariantPrice.create({
        data: {
          variantId,
          priceType: dto.priceType,
          channelId: dto.channelId || null,
          customerId: dto.customerId || null,
          minQuantity: dto.minQuantity,
          maxQuantity: dto.maxQuantity ?? null,
          unitPrice: dto.unitPrice,
          effectiveFrom,
          effectiveTo,
          reason: dto.reason || null,
          createdById: userId,
        },
        include: {
          channel: { select: { id: true, name: true, code: true } },
          customer: { select: { id: true, customerCode: true } },
        },
      });
    });

    await this.auditLogsService.log({
      userId,
      action: 'CREATE_PRICE',
      module: 'PRODUCTS',
      recordId: variantId,
      newValues: {
        priceId: price.id,
        priceType: price.priceType,
        minQuantity: price.minQuantity,
        maxQuantity: price.maxQuantity,
        unitPrice: price.unitPrice,
        effectiveFrom: price.effectiveFrom,
      },
    });
    return price;
  }

  async getEffectivePrice(
    variantId: string,
    options: { quantity: number; channelId?: string; customerId?: string; priceType?: ProductPriceType },
  ) {
    const variant = await this.prisma.productVariant.findUnique({ where: { id: variantId } });
    if (!variant) throw new NotFoundException('Product SKU not found.');
    if (!Number.isInteger(options.quantity) || options.quantity < 1) {
      throw new BadRequestException('Quantity must be a positive whole number.');
    }

    const now = new Date();
    const prices = await this.prisma.productVariantPrice.findMany({
      where: {
        variantId,
        effectiveFrom: { lte: now },
        OR: [{ effectiveTo: null }, { effectiveTo: { gt: now } }],
      },
    });
    const candidates = prices
      .filter(
        (price) =>
          options.quantity >= price.minQuantity &&
          (price.maxQuantity === null || options.quantity <= price.maxQuantity) &&
          (!price.channelId || price.channelId === options.channelId) &&
          (!price.customerId || price.customerId === options.customerId) &&
          (!options.priceType || price.priceType === options.priceType),
      )
      .sort((a, b) => {
        const aSpecificity = Number(!!a.customerId) * 2 + Number(!!a.channelId);
        const bSpecificity = Number(!!b.customerId) * 2 + Number(!!b.channelId);
        return bSpecificity - aSpecificity || b.minQuantity - a.minQuantity;
      });

    if (candidates.length > 0) return { ...candidates[0], source: 'configured' as const };

    const legacyPrice =
      options.priceType === ProductPriceType.MRP
        ? variant.mrp
        : options.priceType === ProductPriceType.COST
          ? variant.costPrice
          : variant.sellingPrice;
    if (legacyPrice <= 0) {
      throw new NotFoundException('No effective price is configured for this SKU and quantity.');
    }
    return {
      variantId,
      priceType: options.priceType || ProductPriceType.STANDARD,
      minQuantity: 1,
      maxQuantity: null,
      unitPrice: legacyPrice,
      effectiveFrom: variant.createdAt,
      effectiveTo: null,
      source: 'legacy' as const,
    };
  }

  async exportExcel(query: ProductQueryDto) {
    const rows = await this.getExportRows(query);
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Product Catalogue');
    sheet.columns = [
      { header: 'Product Name', key: 'name', width: 34 },
      { header: 'Product Code', key: 'productCode', width: 20 },
      { header: 'Category', key: 'category', width: 24 },
      { header: 'Brand', key: 'brand', width: 20 },
      { header: 'Total SKUs', key: 'skuCount', width: 14 },
      { header: 'Minimum Price', key: 'minPrice', width: 16 },
      { header: 'Maximum Price', key: 'maxPrice', width: 16 },
      { header: 'Status', key: 'status', width: 12 },
      { header: 'Created Date', key: 'createdAt', width: 22 },
    ];
    rows.forEach((row) => sheet.addRow(row));
    return workbook.xlsx.writeBuffer();
  }

  async exportCsv(query: ProductQueryDto) {
    const rows = await this.getExportRows(query);
    const columns = [
      'Product Name',
      'Product Code',
      'Category',
      'Brand',
      'Total SKUs',
      'Minimum Price',
      'Maximum Price',
      'Status',
      'Created Date',
    ];
    const escape = (value: string | number | null) =>
      `"${String(value ?? '').replaceAll('"', '""')}"`;
    return [
      columns.map(escape).join(','),
      ...rows.map((row) =>
        [
          row.name,
          row.productCode,
          row.category,
          row.brand,
          row.skuCount,
          row.minPrice,
          row.maxPrice,
          row.status,
          row.createdAt,
        ]
          .map(escape)
          .join(','),
      ),
    ].join('\r\n');
  }

  private async getExportRows(query: ProductQueryDto) {
    const pageSize = 100;
    const allRows: Awaited<ReturnType<ProductsService['findAll']>>['data'] = [];
    const total = await this.prisma.product.count();
    const pages = Math.ceil(total / pageSize);
    for (let page = 1; page <= pages; page++) {
      const result = await this.findAll({ ...query, page, limit: pageSize });
      allRows.push(...result.data);
    }
    return allRows.map((product) => ({
      name: product.name,
      productCode: product.productCode,
      category: product.category.name,
      brand: product.brand || '',
      skuCount: product.totalSkus,
      minPrice: product.priceRange?.min ?? '',
      maxPrice: product.priceRange?.max ?? '',
      status: product.isActive ? 'ACTIVE' : 'INACTIVE',
      createdAt: product.createdAt.toISOString(),
    }));
  }

  private async ensureCategoryExists(id: string) {
    const category = await this.prisma.productCategory.findUnique({ where: { id } });
    if (!category) throw new NotFoundException('Product category not found.');
    return category;
  }

  private async ensureActiveCategory(id: string) {
    const category = await this.ensureCategoryExists(id);
    if (!category.isActive) throw new BadRequestException('Products must use an active category.');
    if (category.parentId) await this.ensureActiveCategory(category.parentId);
    return category;
  }

  private async ensureNoCategoryCycle(categoryId: string, parentId: string) {
    let parent = await this.ensureCategoryExists(parentId);
    while (parent) {
      if (parent.id === categoryId) {
        throw new BadRequestException('A category cannot be moved under one of its descendants.');
      }
      if (!parent.parentId) return;
      parent = await this.ensureCategoryExists(parent.parentId);
    }
  }

  private async ensureProductExists(id: string) {
    const product = await this.prisma.product.findUnique({ where: { id } });
    if (!product) throw new NotFoundException('Product not found.');
    return product;
  }

  private async ensureVariantExists(id: string) {
    const variant = await this.prisma.productVariant.findUnique({ where: { id } });
    if (!variant) throw new NotFoundException('Product SKU not found.');
    return variant;
  }

  private async validateAttributeValues(
    productId: string,
    attributes: { attributeId: string; value: string }[],
  ) {
    const ids = attributes.map((attribute) => attribute.attributeId);
    if (new Set(ids).size !== ids.length) {
      throw new BadRequestException('A variant cannot assign the same attribute more than once.');
    }
    const definedAttributes = await this.prisma.productAttribute.findMany({
      where: { productId },
      select: { id: true, isRequired: true },
    });
    const definedIds = new Set(definedAttributes.map((attribute) => attribute.id));
    if (ids.some((id) => !definedIds.has(id))) {
      throw new BadRequestException('Every variant attribute must be defined on its product.');
    }
    if (definedAttributes.some((attribute) => attribute.isRequired && !ids.includes(attribute.id))) {
      throw new BadRequestException('Every required product attribute must be assigned to the SKU.');
    }
  }

  private throwUniqueConflict(error: unknown, message: string): never {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
      throw new ConflictException(message);
    }
    throw error;
  }
}
