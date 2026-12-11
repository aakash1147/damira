export interface ProductCategory {
  id: string;
  name: string;
  code: string;
  description?: string | null;
  parentId?: string | null;
  parent?: { id: string; name: string; code: string } | null;
  isActive: boolean;
  sortOrder: number;
  _count: { products: number; children: number };
}

export interface ProductListItem {
  id: string;
  name: string;
  sku: string;
  productCode: string;
  brand?: string | null;
  isActive: boolean;
  isArchived?: boolean;
  createdAt: string;
  category: { id: string; name: string };
  totalSkus: number;
  priceRange: { min: number; max: number } | null;
  variants?: ProductVariantSummary[];
  availableStock?: number;
  stockStatus?: 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';
}

export interface ProductVariantSummary {
  id: string;
  name: string;
  sku: string;
  sellingPrice: number;
  wholesalePrice?: number;
  taxRate?: number | null;
  taxInclusive?: boolean;
  availableStock: number | null;
  stockTrackingEnabled: boolean;
}

export interface ProductVariant {
  id: string;
  name: string;
  sku: string;
  barcode?: string | null;
  netQuantity?: number | null;
  quantityUnit: string;
  weightGrams?: number | null;
  weightUnit: string;
  taxRate?: number | null;
  taxInclusive?: boolean;
  sellingPrice: number;
  mrp: number;
  wholesalePrice?: number;
  costPrice?: number;
  manufacturingCost?: number;
  packagingCost?: number;
  labelCost?: number;
  otherCosts?: number;
  discount?: number;
  openingStock?: number;
  reorderLevel?: number;
  warehouseLocation?: string | null;
  stockTrackingEnabled?: boolean;
  isActive: boolean;
  attributeValues: { id: string; value: string; attribute: { id: string; name: string; code: string } }[];
}

export interface ProductRecord
  extends Omit<ProductListItem, 'totalSkus' | 'priceRange' | 'variants'> {
  categoryId: string;
  imageUrl?: string | null;
  shortDescription?: string | null;
  description?: string | null;
  productType?: string | null;
  hsnCode?: string | null;
  ingredients?: string | null;
  foodType?: string | null;
  storageInstructions?: string | null;
  shelfLifeDays?: number | null;
  countryOfOrigin?: string | null;
  manufacturer?: string | null;
  fssaiLicenseRef?: string | null;
  allergenInformation?: string | null;
  nutritionalInformation?: string | null;
  dietaryInformation?: string | null;
  internalNotes?: string | null;
  attributes: { id: string; name: string; code: string; isRequired: boolean; sortOrder: number }[];
  variants: ProductVariant[];
}

export interface ProductPrice {
  id: string;
  priceType: string;
  channelId?: string | null;
  minQuantity: number;
  maxQuantity?: number | null;
  unitPrice: number;
  effectiveFrom: string;
  effectiveTo?: string | null;
  reason?: string | null;
  channel?: { id: string; name: string; code: string } | null;
}

export interface ProductPage<T> {
  data: T[];
  meta: { total: number; page: number; limit: number; totalPages: number };
}

export interface ProductQuery {
  page?: number;
  limit?: number;
  search?: string;
  categoryId?: string;
  status?: 'ACTIVE' | 'INACTIVE' | 'ARCHIVED';
  brand?: string;
  stock?: 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK';
  sortBy?: 'name' | 'createdAt';
  sortOrder?: 'asc' | 'desc';
}
