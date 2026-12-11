import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { ProductCategory } from '../../../core/models/product.model';
import { SkuStockRow, StockOverview, Warehouse } from '../../../core/models/inventory.model';
import { AuthService } from '../../../core/services/auth.service';
import { InventoryService } from '../../../core/services/inventory.service';
import { ProductsService } from '../../../core/services/products.service';

@Component({
  selector: 'app-stock-overview',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './stock-overview.component.html',
  styleUrl: '../inventory-shared.scss',
})
export class StockOverviewComponent implements OnInit {
  private readonly inventoryService = inject(InventoryService);
  private readonly productsService = inject(ProductsService);
  private readonly authService = inject(AuthService);

  overview = signal<StockOverview | null>(null);
  rows = signal<SkuStockRow[]>([]);
  categories = signal<ProductCategory[]>([]);
  warehouses = signal<Warehouse[]>([]);
  loading = signal(false);
  error = signal<string | null>(null);

  search = '';
  categoryId = '';
  warehouseId = '';
  stockStatus: 'ALL' | 'IN_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK' | 'ZERO_STOCK' = 'ALL';
  sortBy: 'productName' | 'sku' | 'onHandStock' | 'availableStock' | 'reorderLevel' | 'updatedAt' = 'productName';
  sortOrder: 'asc' | 'desc' = 'asc';

  page = signal(1);
  totalPages = signal(1);
  total = signal(0);

  ngOnInit(): void {
    this.productsService.getCategories().subscribe({
      next: (cats) => this.categories.set(cats),
    });
    this.inventoryService.listWarehouses().subscribe({
      next: (wh) => this.warehouses.set(wh),
    });
    this.refreshAll();
  }

  refreshAll(): void {
    this.loadOverview();
    this.loadStock();
  }

  loadOverview(): void {
    this.inventoryService.getOverview(this.warehouseId || undefined).subscribe({
      next: (data) => this.overview.set(data),
      error: (err: HttpErrorResponse) => this.error.set(this.errMsg(err)),
    });
  }

  loadStock(): void {
    this.loading.set(true);
    this.error.set(null);
    this.inventoryService
      .getStockList({
        page: this.page(),
        limit: 25,
        search: this.search.trim() || undefined,
        categoryId: this.categoryId || undefined,
        warehouseId: this.warehouseId || undefined,
        stockStatus: this.stockStatus,
        sortBy: this.sortBy,
        sortOrder: this.sortOrder,
      })
      .subscribe({
        next: (res) => {
          this.rows.set(res.data);
          this.total.set(res.meta.total);
          this.totalPages.set(Math.max(1, res.meta.totalPages));
          this.loading.set(false);
        },
        error: (err: HttpErrorResponse) => {
          this.error.set(this.errMsg(err));
          this.loading.set(false);
        },
      });
  }

  onWarehouseChange(): void {
    this.page.set(1);
    this.refreshAll();
  }

  toggleSort(col: typeof this.sortBy): void {
    if (this.sortBy === col) {
      this.sortOrder = this.sortOrder === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortBy = col;
      this.sortOrder = 'asc';
    }
    this.loadStock();
  }

  changePage(nextPage: number): void {
    this.page.set(nextPage);
    this.loadStock();
  }

  exportStock(format: 'csv' | 'excel'): void {
    const reportType =
      this.stockStatus === 'LOW_STOCK'
        ? 'LOW_STOCK'
        : this.stockStatus === 'OUT_OF_STOCK'
          ? 'OUT_OF_STOCK'
          : 'CURRENT_STOCK';
    this.inventoryService
      .exportReport(reportType, format, {
        categoryId: this.categoryId || undefined,
        warehouseId: this.warehouseId || undefined,
        search: this.search.trim() || undefined,
      })
      .subscribe({
        next: (blob) => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `DAMIRA_Stock_${Date.now()}.${format === 'csv' ? 'csv' : 'xlsx'}`;
          a.click();
          URL.revokeObjectURL(url);
        },
        error: (err: HttpErrorResponse) => this.error.set(this.errMsg(err)),
      });
  }

  can(action: string): boolean {
    return this.authService.hasPermission('INVENTORY', action);
  }

  private errMsg(err: HttpErrorResponse): string {
    const msg = err.error?.message;
    return Array.isArray(msg) ? msg.join(', ') : msg || 'Failed to load stock data.';
  }
}
