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
}

export interface ProductVariantSummary {
  id: string;
  name: string;
  sku: string;
  sellingPrice: number;
  wholesalePrice?: number;
  taxRate?: number | null;
  taxInclusive?: boolean;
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
  sortBy?: 'name' | 'createdAt';
  sortOrder?: 'asc' | 'desc';
}

export interface ProductVariantForm {
  id?: string;
  name: string;
  sku: string;
  barcode: string;
  netQuantity: number | null;
  quantityUnit: string;
  mrp: number | null;
  sellingPrice: number | null;
  wholesalePrice: number | null;
  purchaseCost: number | null;
  manufacturingCost: number | null;
  packagingCost: number | null;
  labelCost: number | null;
  otherCosts: number | null;
  taxRate: number | null;
  taxInclusive: boolean;
  discount: number;
  isActive: boolean;
}

export interface ProductFormData {
  name: string;
  productCode: string;
  slug: string;
  isActive: boolean;
  categoryId: string;
  shortDescription: string;
  description: string;
  brand: string;
  productType: string;
  hsnCode: string;
  imageUrl: string;
  ingredients: string;
  foodType: string;
  storageInstructions: string;
  shelfLifeDays: number | null;
  countryOfOrigin: string;
  manufacturer: string;
  fssaiLicenseRef: string;
  allergenInformation: string;
  nutritionalInformation: string;
  dietaryInformation: string;
  internalNotes: string;
  packerName: string;
  packerAddress: string;
  bestBeforeInformation: string;
  variants: ProductVariantForm[];
}
