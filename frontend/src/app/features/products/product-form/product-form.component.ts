import { HttpErrorResponse } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { ProductCategory, ProductRecord } from '../../../core/models/product.model';
import { ProductsService } from '../../../core/services/products.service';

interface ProductVariantForm {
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
  openingStock: number;
  reorderLevel: number;
  warehouseLocation: string;
  stockTrackingEnabled: boolean;
  isActive: boolean;
}

interface ProductFormData {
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
  batchTrackingEnabled: boolean;
  manufacturingDateTracking: boolean;
  expiryDateTracking: boolean;
  bestBeforeInformation: string;
  variants: ProductVariantForm[];
}

@Component({
  selector: 'app-product-form',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './product-form.component.html',
  styleUrl: '../product-catalogue/product-catalogue.component.scss',
})
export class ProductFormComponent implements OnInit {
  private readonly productsService = inject(ProductsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  mode: 'create' | 'edit' = 'create';
  productId: string | null = null;
  categories = signal<ProductCategory[]>([]);
  loading = signal(false);
  saving = signal(false);
  error = signal<string | null>(null);
  productForm: ProductFormData = this.emptyProductForm();

  ngOnInit(): void {
    this.loading.set(true);
    this.productsService.getCategories(true).subscribe({
      next: (categories) => this.categories.set(categories),
      error: (error: HttpErrorResponse) => this.error.set(this.errorMessage(error)),
    });

    const id = this.route.snapshot.paramMap.get('id');
    const isEditRoute = this.route.snapshot.url.some((segment) => segment.path === 'edit');
    if (id && id !== 'new' && isEditRoute) {
      this.mode = 'edit';
      this.productId = id;
      this.loadProduct(id);
    } else {
      this.mode = 'create';
      this.loading.set(false);
    }
  }

  loadProduct(id: string): void {
    this.loading.set(true);
    this.productsService.getProduct(id).subscribe({
      next: (product) => {
        this.productForm = this.formFromProduct(product);
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.error.set(this.errorMessage(error));
        this.loading.set(false);
      },
    });
  }

  addVariant(): void {
    this.productForm.variants.push(this.emptyVariant());
  }

  duplicateVariant(index: number): void {
    const copy = { ...this.productForm.variants[index] };
    copy.id = undefined;
    copy.sku = '';
    copy.barcode = '';
    this.productForm.variants.splice(index + 1, 0, copy);
  }

  removeVariant(index: number): void {
    const variant = this.productForm.variants[index];
    if (this.mode === 'edit' && variant.id) return;
    if (this.productForm.variants.length > 1) {
      this.productForm.variants.splice(index, 1);
    }
  }

  saveAsDraft(): void {
    this.productForm.isActive = false;
    this.save();
  }

  saveAndActivate(): void {
    this.productForm.isActive = true;
    this.save();
  }

  save(): void {
    this.saving.set(true);
    this.error.set(null);
    if (this.mode === 'create') {
      this.productsService.createProduct(this.productForm).subscribe({
        next: (product) => this.finishSave(product.id),
        error: (error: HttpErrorResponse) => this.showSaveError(error),
      });
      return;
    }

    if (!this.productId) {
      this.showSaveError(null);
      return;
    }
    const { isActive: _isActive, variants: _variants, ...productPayload } = this.productForm;
    this.productsService.updateProduct(this.productId, productPayload).subscribe({
      next: (product) => this.saveVariants(product),
      error: (error: HttpErrorResponse) => this.showSaveError(error),
    });
  }

  private saveVariants(product: ProductRecord): void {
    const requests = this.productForm.variants.map((variant) => {
      const payload = { ...variant };
      delete payload.id;
      if (variant.id) {
        delete payload.openingStock;
        delete payload.purchaseCost;
      }
      return variant.id
        ? this.productsService.updateVariant(variant.id, payload)
        : this.productsService.createVariant(product.id, payload);
    });

    if (!requests.length) {
      this.finishSave(product.id);
      return;
    }

    let remaining = requests.length;
    let firstError: HttpErrorResponse | null = null;
    requests.forEach((request) => request.subscribe({
      next: () => {
        remaining -= 1;
        if (remaining === 0) firstError ? this.showSaveError(firstError) : this.finishSave(product.id);
      },
      error: (error: HttpErrorResponse) => {
        firstError = firstError || error;
        remaining -= 1;
        if (remaining === 0) this.showSaveError(firstError);
      },
    }));
  }

  private finishSave(id: string): void {
    this.saving.set(false);
    this.router.navigate(['/products', id]);
  }

  private showSaveError(error: HttpErrorResponse | null): void {
    this.error.set(error ? this.errorMessage(error) : 'Product ID is missing.');
    this.saving.set(false);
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
    return taxableRevenue - Number(variant.discount || 0) - this.variantTotalCost(index);
  }

  private formFromProduct(product: ProductRecord): ProductFormData {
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
      shelfLifeDays: product.shelfLifeDays ?? null,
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
        id: variant.id,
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

  private emptyVariant(): ProductVariantForm {
    return {
      name: '', sku: '', barcode: '', netQuantity: null, quantityUnit: 'g',
      mrp: null, sellingPrice: null, wholesalePrice: null,
      purchaseCost: null, manufacturingCost: null, packagingCost: null,
      labelCost: null, otherCosts: null, taxRate: null, taxInclusive: false,
      discount: 0, openingStock: 0, reorderLevel: 0, warehouseLocation: '',
      stockTrackingEnabled: true, isActive: true,
    };
  }

  private emptyProductForm(): ProductFormData {
    return {
      name: '', productCode: '', slug: '', isActive: true, categoryId: '',
      shortDescription: '', description: '', brand: 'DAMIRA by Gupta', productType: '', hsnCode: '',
      imageUrl: '', ingredients: '', foodType: '', storageInstructions: '',
      shelfLifeDays: null, countryOfOrigin: '', manufacturer: '', fssaiLicenseRef: '',
      allergenInformation: '', nutritionalInformation: '', dietaryInformation: '',
      internalNotes: '', packerName: '', packerAddress: '',
      batchTrackingEnabled: false, manufacturingDateTracking: false,
      expiryDateTracking: false, bestBeforeInformation: '',
      variants: [this.emptyVariant()],
    };
  }

  private errorMessage(error: HttpErrorResponse): string {
    if (error.status === 403) return 'Access denied. Your account does not have permission for this action.';
    const message = error.error?.message;
    return Array.isArray(message) ? message.join(', ') : message || 'The product request failed. Please try again.';
  }
}
