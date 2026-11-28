import { HttpErrorResponse } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { ProductCategory } from '../../../core/models/product.model';
import { ProductsService } from '../../../core/services/products.service';

@Component({
  selector: 'app-product-categories',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './product-categories.component.html',
  styleUrl: './product-categories.component.scss',
})
export class ProductCategoriesComponent implements OnInit {
  private readonly productsService = inject(ProductsService);
  categories = signal<ProductCategory[]>([]);
  loading = signal(true);
  saving = signal(false);
  error = signal<string | null>(null);
  editingId: string | null = null;
  form = this.emptyForm();

  ngOnInit(): void {
    this.loadCategories();
  }

  loadCategories(): void {
    this.loading.set(true);
    this.error.set(null);
    this.productsService.getCategories(true).subscribe({
      next: (categories) => {
        this.categories.set(categories);
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.error.set(this.errorMessage(error));
        this.loading.set(false);
      },
    });
  }

  edit(category: ProductCategory): void {
    this.editingId = category.id;
    this.form = {
      name: category.name,
      code: category.code,
      description: category.description || '',
      parentId: category.parentId || '',
      sortOrder: category.sortOrder,
    };
  }

  cancelEdit(): void {
    this.editingId = null;
    this.form = this.emptyForm();
  }

  save(): void {
    this.saving.set(true);
    this.error.set(null);
    const payload = { ...this.form, parentId: this.form.parentId || null };
    const request = this.editingId
      ? this.productsService.updateCategory(this.editingId, payload)
      : this.productsService.createCategory(payload);
    request.subscribe({
      next: () => {
        this.cancelEdit();
        this.saving.set(false);
        this.loadCategories();
      },
      error: (error: HttpErrorResponse) => {
        this.error.set(this.errorMessage(error));
        this.saving.set(false);
      },
    });
  }

  toggleStatus(category: ProductCategory): void {
    this.productsService.setCategoryStatus(category.id, !category.isActive).subscribe({
      next: () => this.loadCategories(),
      error: (error: HttpErrorResponse) => this.error.set(this.errorMessage(error)),
    });
  }

  canBeParent(category: ProductCategory): boolean {
    return category.id !== this.editingId && category.isActive;
  }

  private emptyForm() {
    return { name: '', code: '', description: '', parentId: '', sortOrder: 0 };
  }

  private errorMessage(error: HttpErrorResponse): string {
    if (error.status === 403) return 'Access denied. Your account cannot manage product categories.';
    const message = error.error?.message;
    return Array.isArray(message) ? message.join(', ') : message || 'The category request failed. Please try again.';
  }
}
