import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { StockReportResponse, StockReportType, Warehouse } from '../../../core/models/inventory.model';
import { ProductCategory } from '../../../core/models/product.model';
import { AuthService } from '../../../core/services/auth.service';
import { InventoryService } from '../../../core/services/inventory.service';
import { ProductsService } from '../../../core/services/products.service';

@Component({
  selector: 'app-stock-reports',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './stock-reports.component.html',
  styleUrl: '../inventory-shared.scss',
})
export class StockReportsComponent implements OnInit {
  private readonly inventoryService = inject(InventoryService);
  private readonly productsService = inject(ProductsService);
  private readonly authService = inject(AuthService);

  reportType: StockReportType = 'CURRENT_STOCK';
  categoryId = '';
  warehouseId = '';
  startDate = '';
  endDate = '';
  search = '';

  categories = signal<ProductCategory[]>([]);
  warehouses = signal<Warehouse[]>([]);
  report = signal<StockReportResponse | null>(null);
  loading = signal(false);
  error = signal<string | null>(null);

  readonly reportTabs: { key: StockReportType; label: string }[] = [
    { key: 'CURRENT_STOCK', label: 'Current Stock' },
    { key: 'SKU_WISE', label: 'SKU-Wise Stock' },
    { key: 'PRODUCT_WISE', label: 'Product-Wise Stock' },
    { key: 'LOW_STOCK', label: 'Low Stock' },
    { key: 'OUT_OF_STOCK', label: 'Out of Stock' },
    { key: 'MOVEMENT', label: 'Stock Movement' },
    { key: 'VALUATION', label: 'Stock Valuation' },
    { key: 'DAMAGED', label: 'Damaged Stock' },
    { key: 'EXPIRY', label: 'Expiry Report' },
    { key: 'STOCK_COUNT_VARIANCE', label: 'Count Variance' },
    { key: 'WAREHOUSE_STOCK', label: 'Warehouse Stock' },
  ];

  ngOnInit(): void {
    this.productsService.getCategories().subscribe({ next: (c) => this.categories.set(c) });
    this.inventoryService.listWarehouses().subscribe({ next: (w) => this.warehouses.set(w) });
    this.loadReport();
  }

  selectReport(t: StockReportType): void {
    this.reportType = t;
    this.loadReport();
  }

  loadReport(): void {
    this.loading.set(true);
    this.error.set(null);
    this.inventoryService
      .getReport(this.reportType, {
        categoryId: this.categoryId || undefined,
        warehouseId: this.warehouseId || undefined,
        startDate: this.startDate || undefined,
        endDate: this.endDate || undefined,
        search: this.search.trim() || undefined,
      })
      .subscribe({
        next: (res) => {
          this.report.set(res);
          this.loading.set(false);
        },
        error: (err: HttpErrorResponse) => {
          this.error.set(err.error?.message || 'Failed to generate report.');
          this.loading.set(false);
        },
      });
  }

  exportReport(format: 'csv' | 'excel'): void {
    this.inventoryService
      .exportReport(this.reportType, format, {
        categoryId: this.categoryId || undefined,
        warehouseId: this.warehouseId || undefined,
        startDate: this.startDate || undefined,
        endDate: this.endDate || undefined,
        search: this.search.trim() || undefined,
      })
      .subscribe({
        next: (blob) => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `DAMIRA_${this.reportType}_${Date.now()}.${format === 'csv' ? 'csv' : 'xlsx'}`;
          a.click();
          URL.revokeObjectURL(url);
        },
      });
  }

  summaryEntries(summary: Record<string, number | string>): { key: string; value: number | string }[] {
    return Object.entries(summary).map(([key, value]) => ({
      key: key.replace(/([A-Z])/g, ' $1').trim(),
      value,
    }));
  }

  canExport(): boolean {
    return this.authService.hasPermission('INVENTORY', 'EXPORT');
  }
}
