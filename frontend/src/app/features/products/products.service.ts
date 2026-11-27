import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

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
  createdAt: string;
  category: { id: string; name: string };
  totalSkus: number;
  priceRange: { min: number; max: number } | null;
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

export interface ProductRecord extends Omit<ProductListItem, 'totalSkus' | 'priceRange'> {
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
  status?: 'ACTIVE' | 'INACTIVE';
  sortBy?: 'name' | 'createdAt';
  sortOrder?: 'asc' | 'desc';
}

@Injectable({ providedIn: 'root' })
export class ProductsService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = environment.apiUrl;

  getSummary(): Observable<{
    totalProducts: number;
    activeProducts: number;
    inactiveProducts: number;
    totalSkus: number;
    productsWithoutPricing: number;
    lowStockProducts: number | null;
    outOfStockProducts: number;
    inventoryTracked: boolean;
  }> {
    return this.http.get<{
      totalProducts: number;
      activeProducts: number;
      inactiveProducts: number;
      totalSkus: number;
      productsWithoutPricing: number;
      lowStockProducts: number | null;
      outOfStockProducts: number;
      inventoryTracked: boolean;
    }>(`${this.apiUrl}/products/summary`);
  }

  getProducts(query: ProductQuery): Observable<ProductPage<ProductListItem>> {
    let params = new HttpParams();
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== '') params = params.set(key, String(value));
    });
    return this.http.get<ProductPage<ProductListItem>>(`${this.apiUrl}/products`, { params });
  }

  getProduct(id: string): Observable<ProductRecord> {
    return this.http.get<ProductRecord>(`${this.apiUrl}/products/${id}`);
  }

  getCategories(includeInactive = false): Observable<ProductCategory[]> {
    return this.http.get<ProductCategory[]>(`${this.apiUrl}/product-categories`, {
      params: { includeInactive: String(includeInactive) },
    });
  }

  createCategory(payload: object): Observable<ProductCategory> {
    return this.http.post<ProductCategory>(`${this.apiUrl}/product-categories`, payload);
  }

  updateCategory(id: string, payload: object): Observable<ProductCategory> {
    return this.http.put<ProductCategory>(`${this.apiUrl}/product-categories/${id}`, payload);
  }

  setCategoryStatus(id: string, isActive: boolean): Observable<ProductCategory> {
    return this.http.patch<ProductCategory>(`${this.apiUrl}/product-categories/${id}/status`, { isActive });
  }

  createProduct(payload: object): Observable<ProductRecord> {
    return this.http.post<ProductRecord>(`${this.apiUrl}/products`, payload);
  }

  updateProduct(id: string, payload: object): Observable<ProductRecord> {
    return this.http.put<ProductRecord>(`${this.apiUrl}/products/${id}`, payload);
  }

  setProductStatus(id: string, isActive: boolean): Observable<unknown> {
    return this.http.patch(`${this.apiUrl}/products/${id}/status`, { isActive });
  }

  createVariant(productId: string, payload: object): Observable<ProductVariant> {
    return this.http.post<ProductVariant>(`${this.apiUrl}/products/${productId}/variants`, payload);
  }

  updateVariant(variantId: string, payload: object): Observable<ProductVariant> {
    return this.http.put<ProductVariant>(`${this.apiUrl}/products/variants/${variantId}`, payload);
  }

  setVariantStatus(variantId: string, isActive: boolean): Observable<unknown> {
    return this.http.patch(`${this.apiUrl}/products/variants/${variantId}/status`, { isActive });
  }

  createAttribute(productId: string, payload: object): Observable<unknown> {
    return this.http.post(`${this.apiUrl}/products/${productId}/attributes`, payload);
  }

  getPriceHistory(variantId: string): Observable<ProductPrice[]> {
    return this.http.get<ProductPrice[]>(`${this.apiUrl}/products/variants/${variantId}/prices`);
  }

  createPrice(variantId: string, payload: object): Observable<ProductPrice> {
    return this.http.post<ProductPrice>(`${this.apiUrl}/products/variants/${variantId}/prices`, payload);
  }

  getSalesChannels(): Observable<{ id: string; name: string; code: string }[]> {
    return this.http.get<{ id: string; name: string; code: string }[]>(`${this.apiUrl}/products/sales-channels`);
  }

  exportProducts(format: 'csv' | 'excel', query: ProductQuery): Observable<Blob> {
    let params = new HttpParams();
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== '') params = params.set(key, String(value));
    });
    return this.http.get(`${this.apiUrl}/products/export/${format}`, {
      params,
      responseType: 'blob',
    });
  }
}
