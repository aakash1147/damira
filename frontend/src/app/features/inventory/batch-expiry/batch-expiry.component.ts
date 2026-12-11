import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { StockBatchRecord, StockBatchStatus, Warehouse } from '../../../core/models/inventory.model';
import { InventoryService } from '../../../core/services/inventory.service';

@Component({
  selector: 'app-batch-expiry',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './batch-expiry.component.html',
  styleUrl: '../inventory-shared.scss',
})
export class BatchExpiryComponent implements OnInit {
  private readonly inventoryService = inject(InventoryService);

  batches = signal<StockBatchRecord[]>([]);
  warehouses = signal<Warehouse[]>([]);
  alerts = signal<{ expired: number; expiring30: number; expiring60: number; expiring90: number }>({
    expired: 0,
    expiring30: 0,
    expiring60: 0,
    expiring90: 0,
  });
  selectedBatch = signal<StockBatchRecord | null>(null);

  loading = signal(false);
  error = signal<string | null>(null);
  success = signal<string | null>(null);

  search = '';
  warehouseId = '';
  expiryFilter: 'ALL' | 'EXPIRED' | 'EXPIRING_30' | 'EXPIRING_60' | 'EXPIRING_90' | 'ACTIVE' = 'ALL';
  page = signal(1);
  totalPages = signal(1);

  ngOnInit(): void {
    this.inventoryService.listWarehouses().subscribe({
      next: (whs) => this.warehouses.set(whs),
    });
    this.loadBatches();
  }

  loadBatches(): void {
    this.loading.set(true);
    this.error.set(null);
    this.inventoryService
      .listBatches({
        page: this.page(),
        limit: 25,
        search: this.search.trim() || undefined,
        warehouseId: this.warehouseId || undefined,
        expiryFilter: this.expiryFilter,
      })
      .subscribe({
        next: (res) => {
          this.batches.set(res.data);
          this.totalPages.set(Math.max(1, res.meta.totalPages));
          if (res.alerts) this.alerts.set(res.alerts);
          this.loading.set(false);
        },
        error: (err: HttpErrorResponse) => {
          this.error.set(err.error?.message || 'Failed to load batches.');
          this.loading.set(false);
        },
      });
  }

  setExpiryFilter(f: typeof this.expiryFilter): void {
    this.expiryFilter = f;
    this.page.set(1);
    this.loadBatches();
  }

  viewTraceability(batch: StockBatchRecord): void {
    this.inventoryService.getBatch(batch.id).subscribe({
      next: (detail) => this.selectedBatch.set(detail),
    });
  }

  changeStatus(batch: StockBatchRecord, status: StockBatchStatus): void {
    if (!confirm(`Mark batch ${batch.batchNumber} as ${status}?`)) return;
    this.inventoryService.updateBatchStatus(batch.id, status).subscribe({
      next: () => {
        this.success.set(`Batch ${batch.batchNumber} updated to ${status}.`);
        this.loadBatches();
      },
      error: (err: HttpErrorResponse) => {
        this.error.set(err.error?.message || 'Could not update batch status.');
      },
    });
  }

  daysRemaining(expiryDate?: string | null): number | null {
    if (!expiryDate) return null;
    return Math.ceil((new Date(expiryDate).getTime() - Date.now()) / 86400000);
  }
}
