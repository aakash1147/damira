import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

type ImportVariant = {
  name: string;
  sku: string;
  quantityGrams: number;
  sellingPrice: number;
  mrp: number;
  shopifyVariantId: string;
};

type ImportProduct = {
  name: string;
  slug: string;
  productCode: string;
  description: string;
  imageUrl: string;
  variants: ImportVariant[];
};

const inRupees = (paise: number) => paise / 100;

const products: ImportProduct[] = [
  {
    name: 'Pure Banana Powder',
    slug: 'banana-powder',
    productCode: 'DAMIRA-BANANA-POWDER',
    description: 'Add banana flavour to breakfast, drinks and home baking with DAMIRA Banana Powder.',
    imageUrl: 'https://cdn.shopify.com/s/files/1/0871/7248/1236/files/Bananapost1.jpg?v=1795203421',
    variants: [
      { name: '50gm', sku: 'DAM-BANANA-50', quantityGrams: 50, sellingPrice: inRupees(7900), mrp: inRupees(17500), shopifyVariantId: '68470297166036' },
      { name: '100gm', sku: 'DAM-BANANA-100', quantityGrams: 100, sellingPrice: inRupees(15900), mrp: inRupees(35000), shopifyVariantId: '68470297198804' },
      { name: '250gm', sku: 'DAM-BANANA-250', quantityGrams: 250, sellingPrice: inRupees(39900), mrp: inRupees(87500), shopifyVariantId: '68470297231572' },
      { name: '500gm', sku: 'DAM-BANANA-500', quantityGrams: 500, sellingPrice: inRupees(79900), mrp: inRupees(175000), shopifyVariantId: '68470297264340' },
    ],
  },
  {
    name: 'Pure Beetroot Powder',
    slug: 'beetroot-powder',
    productCode: 'DAMIRA-BEETROOT-POWDER',
    description: "Bring beetroot's earthy flavour and deep colour to your kitchen with DAMIRA Beetroot Powder.",
    imageUrl: 'https://cdn.shopify.com/s/files/1/0871/7248/1236/files/PureBeetrootPowderinNature.jpg?v=1795203418',
    variants: [
      { name: '50gm', sku: 'DAM-BEETROOT-50', quantityGrams: 50, sellingPrice: inRupees(8900), mrp: inRupees(15000), shopifyVariantId: '68470296707284' },
      { name: '100gm', sku: 'DAM-BEETROOT-100', quantityGrams: 100, sellingPrice: inRupees(17900), mrp: inRupees(30000), shopifyVariantId: '68470296740052' },
      { name: '250gm', sku: 'DAM-BEETROOT-250', quantityGrams: 250, sellingPrice: inRupees(44900), mrp: inRupees(75000), shopifyVariantId: '68470296772820' },
      { name: '500gm', sku: 'DAM-BEETROOT-500', quantityGrams: 500, sellingPrice: inRupees(89900), mrp: inRupees(150000), shopifyVariantId: '68470296805588' },
    ],
  },
  {
    name: 'Pure Dry Ginger Powder (Saunth)',
    slug: 'ginger-powder',
    productCode: 'DAMIRA-GINGER-POWDER',
    description: 'Add the warm, distinctive flavour of dry ginger to your kitchen with DAMIRA Ginger Powder, also known as saunth.',
    imageUrl: 'https://cdn.shopify.com/s/files/1/0871/7248/1236/files/PureGingerPowderHeritagePoster.jpg?v=1795203417',
    variants: [
      { name: '50gm', sku: 'DAM-GINGER-50', quantityGrams: 50, sellingPrice: inRupees(5500), mrp: inRupees(9000), shopifyVariantId: '68470296346836' },
      { name: '100gm', sku: 'DAM-GINGER-100', quantityGrams: 100, sellingPrice: inRupees(9000), mrp: inRupees(18000), shopifyVariantId: '68470296379604' },
      { name: '250gm', sku: 'DAM-GINGER-250', quantityGrams: 250, sellingPrice: inRupees(26000), mrp: inRupees(45000), shopifyVariantId: '68470296412372' },
      { name: '500gm', sku: 'DAM-GINGER-500', quantityGrams: 500, sellingPrice: inRupees(52500), mrp: inRupees(90000), shopifyVariantId: '68470296445140' },
    ],
  },
  {
    name: 'Pure Garlic Powder',
    slug: 'garlic-powder',
    productCode: 'DAMIRA-GARLIC-POWDER',
    description: 'Bring a convenient, savoury garlic flavour to everyday cooking with DAMIRA Garlic Powder.',
    imageUrl: 'https://cdn.shopify.com/s/files/1/0871/7248/1236/files/PremiumGarlicPowderHeritagePackshot.jpg?v=1795203415',
    variants: [
      { name: '50gm', sku: 'DAM-GARLIC-50', quantityGrams: 50, sellingPrice: inRupees(4900), mrp: inRupees(10000), shopifyVariantId: '68470295757012' },
      { name: '100gm', sku: 'DAM-GARLIC-100', quantityGrams: 100, sellingPrice: inRupees(9500), mrp: inRupees(20000), shopifyVariantId: '68470295789780' },
      { name: '250gm', sku: 'DAM-GARLIC-250', quantityGrams: 250, sellingPrice: inRupees(23900), mrp: inRupees(50000), shopifyVariantId: '68470295822548' },
      { name: '500gm', sku: 'DAM-GARLIC-500', quantityGrams: 500, sellingPrice: inRupees(47500), mrp: inRupees(100000), shopifyVariantId: '68470295855316' },
    ],
  },
  {
    name: 'Pure Mango Powder',
    slug: 'mango-powder',
    productCode: 'DAMIRA-MANGO-POWDER',
    description: 'Bring a taste of mango to drinks, desserts and everyday kitchen creations with DAMIRA Mango Powder.',
    imageUrl: 'https://cdn.shopify.com/s/files/1/0871/7248/1236/files/PureMangoPowderinaTropicalSetting.jpg?v=1795203420',
    variants: [
      { name: '50gm', sku: 'DAM-MANGO-50', quantityGrams: 50, sellingPrice: inRupees(11900), mrp: inRupees(17500), shopifyVariantId: '68470296903892' },
      { name: '100gm', sku: 'DAM-MANGO-100', quantityGrams: 100, sellingPrice: inRupees(23900), mrp: inRupees(35000), shopifyVariantId: '68470296936660' },
      { name: '250gm', sku: 'DAM-MANGO-250', quantityGrams: 250, sellingPrice: inRupees(59900), mrp: inRupees(87500), shopifyVariantId: '68470296969428' },
      { name: '500gm', sku: 'DAM-MANGO-500', quantityGrams: 500, sellingPrice: inRupees(119900), mrp: inRupees(175000), shopifyVariantId: '68470297002196' },
    ],
  },
];

async function main() {
  const category = await prisma.productCategory.upsert({
    where: { name: 'Food Powders' },
    update: { isActive: true },
    create: {
      name: 'Food Powders',
      code: 'FOOD_POWDER',
      description: 'DAMIRA food powders for everyday drinks, baking and cooking.',
      sortOrder: 10,
      isActive: true,
    },
  });

  let updatedProducts = 0;
  let updatedVariants = 0;

  for (const item of products) {
    const existing = await prisma.product.findFirst({
      where: {
        OR: [
          { slug: item.slug },
          { productCode: item.productCode },
          { name: item.name },
        ],
      },
    });

    const basePrice = Math.min(...item.variants.map((variant) => variant.sellingPrice));

    const product = existing
      ? await prisma.product.update({
          where: { id: existing.id },
          data: {
            categoryId: category.id,
            name: item.name,
            sku: existing.sku,
            slug: item.slug,
            productCode: item.productCode,
            shortDescription: item.description,
            description: item.description,
            brand: 'Damira',
            productType: 'Natural Food Powder',
            imageUrl: item.imageUrl,
            basePrice,
            costPrice: basePrice,
            isActive: true,
            isArchived: false,
          },
        })
      : await prisma.product.create({
          data: {
            categoryId: category.id,
            name: item.name,
            sku: item.productCode,
            slug: item.slug,
            productCode: item.productCode,
            shortDescription: item.description,
            description: item.description,
            brand: 'Damira',
            productType: 'Natural Food Powder',
            imageUrl: item.imageUrl,
            basePrice,
            costPrice: basePrice,
            isActive: true,
            isArchived: false,
          },
        });

    updatedProducts += 1;

    const sizeAttribute = await prisma.productAttribute.upsert({
      where: {
        productId_code: {
          productId: product.id,
          code: 'SIZE',
        },
      },
      update: { name: 'Size', isRequired: true, sortOrder: 1 },
      create: {
        productId: product.id,
        name: 'Size',
        code: 'SIZE',
        isRequired: true,
        sortOrder: 1,
      },
    });

    for (const variant of item.variants) {
      const existingVariant = await prisma.productVariant.findUnique({
        where: { sku: variant.sku },
      });

      const savedVariant = existingVariant
        ? await prisma.productVariant.update({
            where: { id: existingVariant.id },
            data: {
              productId: product.id,
              name: variant.name,
              sku: variant.sku,
              netQuantity: variant.quantityGrams,
              quantityUnit: 'g',
              weightGrams: variant.quantityGrams,
              weightUnit: 'g',
              mrp: variant.mrp,
              sellingPrice: variant.sellingPrice,
              wholesalePrice: variant.sellingPrice,
              costPrice: variant.sellingPrice,
              isActive: true,
            },
          })
        : await prisma.productVariant.create({
            data: {
              productId: product.id,
              name: variant.name,
              sku: variant.sku,
              netQuantity: variant.quantityGrams,
              quantityUnit: 'g',
              weightGrams: variant.quantityGrams,
              weightUnit: 'g',
              mrp: variant.mrp,
              sellingPrice: variant.sellingPrice,
              wholesalePrice: variant.sellingPrice,
              costPrice: variant.sellingPrice,
              isActive: true,
            },
          });

      updatedVariants += 1;

      await prisma.productVariantAttributeValue.upsert({
        where: {
          variantId_attributeId: {
            variantId: savedVariant.id,
            attributeId: sizeAttribute.id,
          },
        },
        update: { value: variant.name },
        create: {
          variantId: savedVariant.id,
          attributeId: sizeAttribute.id,
          value: variant.name,
        },
      });

      await prisma.productChannelListing.upsert({
        where: {
          variantId_channel: {
            variantId: savedVariant.id,
            channel: 'SHOPIFY',
          },
        },
        update: {
          productId: product.id,
          externalProductId: item.slug,
          externalSku: variant.sku,
          sellingPrice: variant.sellingPrice,
          listingStatus: 'ACTIVE',
          channelTitle: `${item.name} - ${variant.name}`,
          channelDescription: item.description,
        },
        create: {
          productId: product.id,
          variantId: savedVariant.id,
          channel: 'SHOPIFY',
          externalProductId: item.slug,
          externalSku: variant.sku,
          sellingPrice: variant.sellingPrice,
          listingStatus: 'ACTIVE',
          channelTitle: `${item.name} - ${variant.name}`,
          channelDescription: item.description,
        },
      });
    }
  }

  console.log(`Imported ${updatedProducts} products and ${updatedVariants} variants.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
