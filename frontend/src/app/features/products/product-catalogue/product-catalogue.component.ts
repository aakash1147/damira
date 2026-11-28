import { HttpErrorResponse } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import {
  ProductCategory,
  ProductListItem,
  ProductPrice,
  ProductQuery,
  ProductRecord,
} from '../../../core/models/product.model';
import { ProductsService } from '../../../core/services/products.service';

@Component({
  selector: 'app-product-catalogue',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './product-catalogue.component.html',
  styleUrl: './product-catalogue.component.scss',
})
export class ProductCatalogueComponent implements OnInit {
  private readonly productsService = inject(ProductsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly authService = inject(AuthService);

  mode: 'list' | 'create' | 'detail' = 'list';
  productId: string | null = null;
  items = signal<ProductListItem[]>([]);
  categories = signal<ProductCategory[]>([]);
  product = signal<ProductRecord | null>(null);
  priceHistory = signal<ProductPrice[]>([]);
  selectedVariantId = signal<string | null>(null);
  channels = signal<{ id: string; name: string; code: string }[]>([]);
  loading = signal(false);
  saving = signal(false);
  error = signal<string | null>(null);
  page = signal(1);
  totalPages = signal(1);
  total = signal(0);
  summary = signal<{
    totalProducts: number;
    activeProducts: number;
    inactiveProducts: number;
    draftProducts: number;
    archivedProducts: number;
    totalSkus: number;
    productsWithoutPricing: number;
    lowStockProducts: number | null;
    outOfStockProducts: number;
    inventoryTracked: boolean;
  } | null>(null);

  search = '';
  categoryId = '';
  status: '' | 'ACTIVE' | 'INACTIVE' | 'ARCHIVED' = '';
  brand = '';
  stock: '' | 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK' = '';
  editing = false;
  editingVariantId: string | null = null;
  variantAttributes: Record<string, string> = {};
  productForm = this.emptyProductForm();
  variantForm = { name: '', sku: '', barcode: '', weightGrams: null as number | null, taxRate: null as number | null };
  attributeForm = { name: '', code: '', isRequired: false };
  priceForm = {
    priceType: 'STANDARD',
    channelId: '',
    minQuantity: 1,
    maxQuantity: null as number | null,
    unitPrice: null as number | null,
    effectiveFrom: new Date().toISOString().slice(0, 10),
    reason: '',
  };

  ngOnInit(): void {
    if (this.canViewPricing()) {
      this.productsService.getSalesChannels().subscribe({
        next: (channels) => this.channels.set(channels),
        error: (error: HttpErrorResponse) => this.error.set(this.errorMessage(error)),
      });
    }
    this.productsService.getCategories().subscribe({
      next: (categories) => this.categories.set(categories),
      error: (error: HttpErrorResponse) => this.error.set(this.errorMessage(error)),
    });

    const id = this.route.snapshot.paramMap.get('id');
    const routeSegment = this.route.snapshot.url[0]?.path;
    if (id === 'new' || routeSegment === 'new' || routeSegment === 'create') {
      this.mode = 'create';
    } else if (id) {
      this.mode = 'detail';
      this.productId = id;
      this.editing = this.route.snapshot.url.some((segment) => segment.path === 'edit');
      this.loadProduct();
    } else {
      this.mode = 'list';
      this.loadProducts();
    }
    if (this.mode === 'list') {
      this.productsService.getSummary().subscribe({
        next: (summary) => this.summary.set(summary),
        error: (error: HttpErrorResponse) => this.error.set(this.errorMessage(error)),
      });
    }
  }

  loadProducts(): void {
    this.loading.set(true);
    this.error.set(null);
    const query: ProductQuery = {
      page: this.page(),
      limit: 20,
      search: this.search.trim() || undefined,
      categoryId: this.categoryId || undefined,
      status: this.status || undefined,
      brand: this.brand.trim() || undefined,
      stock: this.stock || undefined,
    };
    this.productsService.getProducts(query).subscribe({
      next: (result) => {
        this.items.set(result.data);
        this.total.set(result.meta.total);
        this.totalPages.set(result.meta.totalPages);
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.error.set(this.errorMessage(error));
        this.loading.set(false);
      },
    });
  }

  loadProduct(): void {
    if (!this.productId) return;
    this.loading.set(true);
    this.error.set(null);
    this.productsService.getProduct(this.productId).subscribe({
      next: (product) => {
        this.product.set(product);
        this.productForm = this.formFromProduct(product);
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.error.set(this.errorMessage(error));
        this.loading.set(false);
      },
    });
  }

  saveAsDraft(): void {
    this.productForm.isActive = false;
    this.saveProduct();
  }

  saveAndActivate(): void {
    this.productForm.isActive = true;
    this.saveProduct();
  }

  saveProduct(): void {
    this.saving.set(true);
    this.error.set(null);
    const request = this.mode === 'create'
      ? this.productsService.createProduct(this.productForm)
      : this.productsService.updateProduct(this.productId!, this.productForm);
    request.subscribe({
      next: (product) => {
        this.saving.set(false);
        this.router.navigate(['/products', product.id]);
      },
      error: (error: HttpErrorResponse) => {
        this.error.set(this.errorMessage(error));
        this.saving.set(false);
      },
    });
  }

  addCreationVariant(): void {
    this.productForm.variants.push({
      name: '', sku: '', barcode: '', netQuantity: null, quantityUnit: 'g',
      mrp: null, sellingPrice: null, wholesalePrice: null,
      purchaseCost: null, manufacturingCost: null, packagingCost: null,
      labelCost: null, otherCosts: null, taxRate: null, taxInclusive: false,
      discount: 0, openingStock: 0, reorderLevel: 0, warehouseLocation: '', stockTrackingEnabled: true,
      isActive: true,
    });
  }

  duplicateCreationVariant(index: number): void {
    const copy = { ...this.productForm.variants[index] };
    copy.sku = '';
    copy.barcode = '';
    this.productForm.variants.splice(index + 1, 0, copy);
  }

  removeCreationVariant(index: number): void {
    if (this.productForm.variants.length > 1) this.productForm.variants.splice(index, 1);
  }

  variantTotalCost(index: number): number {
    const variant = this.productForm.variants[index];
    return Number(variant.purchaseCost || 0) + Number(variant.manufacturingCost || 0)
      + Number(variant.packagingCost || 0) + Number(variant.labelCost || 0)
      + Number(variant.otherCosts || 0);
  }

  variantGrossProfit(index: number): number {
    const variant = this.productForm.variants[index];
    const selling = Number(variant.sellingPrice || 0);
    const taxRate = Number(variant.taxRate || 0);
    const taxableRevenue = variant.taxInclusive && taxRate > 0
      ? selling / (1 + taxRate / 100)
      : selling;
    const discount = Number(variant.discount || 0);
    return taxableRevenue - discount - this.variantTotalCost(index);
  }

  toggleProductStatus(): void {
    const product = this.product();
    if (!product) return;
    this.productsService.setProductStatus(product.id, !product.isActive).subscribe({
      next: () => this.loadProduct(),
      error: (error: HttpErrorResponse) => this.error.set(this.errorMessage(error)),
    });
  }

  archiveProduct(product: ProductListItem): void {
    if (!confirm(`Archive '${product.name}'? Historical orders and reports will remain accessible.`)) return;
    this.loading.set(true);
    this.productsService.archiveProduct(product.id).subscribe({
      next: () => {
        this.loading.set(false);
        this.loadProducts();
      },
      error: (error: HttpErrorResponse) => {
        this.error.set(this.errorMessage(error));
        this.loading.set(false);
      },
    });
  }

  duplicateProduct(product: ProductListItem): void {
    if (!confirm(`Duplicate '${product.name}' as a draft copy?`)) return;
    this.loading.set(true);
    this.productsService.duplicateProduct(product.id).subscribe({
      next: (copy) => {
        this.loading.set(false);
        this.router.navigate(['/products', copy.id, 'edit']);
      },
      error: (error: HttpErrorResponse) => {
        this.error.set(this.errorMessage(error));
        this.loading.set(false);
      },
    });
  }

  addVariant(): void {
    const product = this.product();
    if (!product) return;
    this.saving.set(true);
    const attributes = Object.entries(this.variantAttributes)
      .filter(([, value]) => value.trim())
      .map(([attributeId, value]) => ({ attributeId, value: value.trim() }));
    const payload = { ...this.variantForm, attributes };
    const request = this.editingVariantId
      ? this.productsService.updateVariant(this.editingVariantId, payload)
      : this.productsService.createVariant(product.id, payload);
    request.subscribe({
      next: () => {
        this.cancelVariantEdit();
        this.variantForm = { name: '', sku: '', barcode: '', weightGrams: null, taxRate: null };
        this.saving.set(false);
        this.loadProduct();
      },
      error: (error: HttpErrorResponse) => {
        this.error.set(this.errorMessage(error));
        this.saving.set(false);
      },
    });
  }

  editVariant(variant: ProductRecord['variants'][number]): void {
    this.editingVariantId = variant.id;
    this.variantForm = {
      name: variant.name,
      sku: variant.sku,
      barcode: variant.barcode || '',
      weightGrams: variant.weightGrams ?? null,
      taxRate: variant.taxRate ?? null,
    };
    this.variantAttributes = Object.fromEntries(
      variant.attributeValues.map(({ id: _id, attribute, value }) => [attribute.id, value]),
    );
  }

  cancelVariantEdit(): void {
    this.editingVariantId = null;
    this.variantAttributes = {};
  }

  toggleVariantStatus(variant: ProductRecord['variants'][number]): void {
    this.productsService.setVariantStatus(variant.id, !variant.isActive).subscribe({
      next: () => this.loadProduct(),
      error: (error: HttpErrorResponse) => this.error.set(this.errorMessage(error)),
    });
  }

  addAttribute(): void {
    const product = this.product();
    if (!product) return;
    this.productsService.createAttribute(product.id, this.attributeForm).subscribe({
      next: () => {
        this.attributeForm = { name: '', code: '', isRequired: false };
        this.loadProduct();
      },
      error: (error: HttpErrorResponse) => this.error.set(this.errorMessage(error)),
    });
  }

  showPrices(variantId: string): void {
    this.selectedVariantId.set(variantId);
    this.priceHistory.set([]);
    this.productsService.getPriceHistory(variantId).subscribe({
      next: (prices) => this.priceHistory.set(prices),
      error: (error: HttpErrorResponse) => this.error.set(this.errorMessage(error)),
    });
  }

  addPrice(): void {
    const variantId = this.selectedVariantId();
    if (!variantId) return;
    const payload = {
      ...this.priceForm,
      channelId: this.priceForm.channelId || null,
      effectiveFrom: new Date(`${this.priceForm.effectiveFrom}T00:00:00`).toISOString(),
      maxQuantity: this.priceForm.maxQuantity || null,
    };
    this.saving.set(true);
    this.productsService.createPrice(variantId, payload).subscribe({
      next: () => {
        this.saving.set(false);
        this.showPrices(variantId);
        this.loadProducts();
      },
      error: (error: HttpErrorResponse) => {
        this.error.set(this.errorMessage(error));
        this.saving.set(false);
      },
    });
  }

  changePage(page: number): void {
    this.page.set(page);
    this.loadProducts();
  }

  exportProducts(format: 'csv' | 'excel'): void {
    const query: ProductQuery = {
      search: this.search.trim() || undefined,
      categoryId: this.categoryId || undefined,
      status: this.status || undefined,
      brand: this.brand.trim() || undefined,
      stock: this.stock || undefined,
    };
    this.productsService.exportProducts(format, query).subscribe({
      next: (file) => {
        const url = URL.createObjectURL(file);
        const link = document.createElement('a');
        link.href = url;
        link.download = `DAMIRA_Products_${Date.now()}.${format === 'csv' ? 'csv' : 'xlsx'}`;
        link.click();
        URL.revokeObjectURL(url);
      },
      error: (error: HttpErrorResponse) => this.error.set(this.errorMessage(error)),
    });
  }

  can(permission: string): boolean {
    return this.authService.hasPermission('PRODUCTS', permission);
  }

  canViewPricing(): boolean {
    return this.can('VIEW_PRICING');
  }

  private emptyProductForm() {
    return {
      name: '',
      productCode: '',
      slug: '',
      isActive: true,
      categoryId: '',
      shortDescription: '',
      description: '',
      brand: '',
      productType: '',
      hsnCode: '',
      imageUrl: '',
      ingredients: '',
      foodType: '',
      storageInstructions: '',
      shelfLifeDays: null as number | null,
      countryOfOrigin: '',
      manufacturer: '',
      fssaiLicenseRef: '',
      allergenInformation: '',
      nutritionalInformation: '',
      dietaryInformation: '',
      internalNotes: '',
      packerName: '',
      packerAddress: '',
      batchTrackingEnabled: false,
      manufacturingDateTracking: false,
      expiryDateTracking: false,
      bestBeforeInformation: '',
      variants: [{
        name: '', sku: '', barcode: '', netQuantity: null as number | null, quantityUnit: 'g',
        mrp: null as number | null, sellingPrice: null as number | null, wholesalePrice: null as number | null,
        purchaseCost: null as number | null, manufacturingCost: null as number | null,
        packagingCost: null as number | null, labelCost: null as number | null,
        otherCosts: null as number | null, taxRate: null as number | null, taxInclusive: false,
        discount: 0, openingStock: 0, reorderLevel: 0, warehouseLocation: '',
        stockTrackingEnabled: true, isActive: true,
      }],
    };
  }

  private formFromProduct(product: ProductRecord) {
    return {
      name: product.name,
      productCode: product.productCode || product.sku,
      slug: (product as ProductRecord & { slug?: string }).slug || '',
      isActive: product.isActive,
      categoryId: product.categoryId,
      shortDescription: product.shortDescription || '',
      description: product.description || '',
      brand: product.brand || '',
      productType: product.productType || '',
      hsnCode: product.hsnCode || '',
      imageUrl: product.imageUrl || '',
      ingredients: product.ingredients || '',
      foodType: product.foodType || '',
      storageInstructions: product.storageInstructions || '',
      shelfLifeDays: product.shelfLifeDays,
      countryOfOrigin: product.countryOfOrigin || '',
      manufacturer: product.manufacturer || '',
      fssaiLicenseRef: product.fssaiLicenseRef || '',
      allergenInformation: product.allergenInformation || '',
      nutritionalInformation: product.nutritionalInformation || '',
      dietaryInformation: product.dietaryInformation || '',
      internalNotes: product.internalNotes || '',
      packerName: (product as ProductRecord & { packerName?: string }).packerName || '',
      packerAddress: (product as ProductRecord & { packerAddress?: string }).packerAddress || '',
      batchTrackingEnabled: (product as ProductRecord & { batchTrackingEnabled?: boolean }).batchTrackingEnabled || false,
      manufacturingDateTracking: (product as ProductRecord & { manufacturingDateTracking?: boolean }).manufacturingDateTracking || false,
      expiryDateTracking: (product as ProductRecord & { expiryDateTracking?: boolean }).expiryDateTracking || false,
      bestBeforeInformation: (product as ProductRecord & { bestBeforeInformation?: string }).bestBeforeInformation || '',
      variants: product.variants.map((variant) => ({
        name: variant.name,
        sku: variant.sku,
        barcode: variant.barcode || '',
        netQuantity: variant.netQuantity ?? null,
        quantityUnit: variant.quantityUnit || 'g',
        mrp: variant.mrp ?? null,
        sellingPrice: variant.sellingPrice ?? null,
        wholesalePrice: variant.wholesalePrice ?? null,
        purchaseCost: variant.costPrice ?? null,
        manufacturingCost: variant.manufacturingCost ?? null,
        packagingCost: variant.packagingCost ?? null,
        labelCost: variant.labelCost ?? null,
        otherCosts: variant.otherCosts ?? null,
        taxRate: variant.taxRate ?? null,
        taxInclusive: variant.taxInclusive ?? false,
        discount: variant.discount ?? 0,
        openingStock: variant.openingStock ?? 0,
        reorderLevel: variant.reorderLevel ?? 0,
        warehouseLocation: variant.warehouseLocation || '',
        stockTrackingEnabled: variant.stockTrackingEnabled ?? true,
        isActive: variant.isActive,
      })),
    };
  }

  private errorMessage(error: HttpErrorResponse): string {
    if (error.status === 403) return 'Access denied. Your account does not have permission for this action.';
    const message = error.error?.message;
    return Array.isArray(message) ? message.join(', ') : message || 'The product request failed. Please try again.';
  }
}
