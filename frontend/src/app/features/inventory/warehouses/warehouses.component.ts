import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { SkuStockRow, Warehouse } from '../../../core/models/inventory.model';
import { InventoryService } from '../../../core/services/inventory.service';

@Component({
  selector: 'app-warehouses',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './warehouses.component.html',
  styleUrl: '../inventory-shared.scss',
})
export class WarehousesComponent implements OnInit {
  private readonly inventoryService = inject(InventoryService);

  warehouses = signal<Warehouse[]>([]);
  skus = signal<SkuStockRow[]>([]);
  loading = signal(false);
  saving = signal(false);
  error = signal<string | null>(null);
  success = signal<string | null>(null);

  // Create warehouse form
  newWh = { code: '', name: '', city: '', state: '', address: '', isDefault: false };

  // Stock transfer form
  fromWarehouseId = '';
  toWarehouseId = '';
  transferNotes = '';
  transferItems: { variantId: string; quantity: number }[] = [{ variantId: '', quantity: 1 }];

  ngOnInit(): void {
    this.loadWarehouses();
    this.inventoryService.getStockList({ page: 1, limit: 200 }).subscribe({
      next: (res) => this.skus.set(res.data),
    });
  }

  loadWarehouses(): void {
    this.loading.set(true);
    this.inventoryService.listWarehouses(true).subscribe({
      next: (whs) => {
        this.warehouses.set(whs);
        const active = whs.filter((w) => w.isActive);
        if (active.length >= 1 && !this.fromWarehouseId) this.fromWarehouseId = active[0].id;
        if (active.length >= 2 && !this.toWarehouseId) this.toWarehouseId = active[1].id;
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.error.set(err.error?.message || 'Failed to load warehouses.');
        this.loading.set(false);
      },
    });
  }

  createWarehouse(): void {
    if (!this.newWh.code.trim() || !this.newWh.name.trim()) {
      this.error.set('Warehouse code and name are required.');
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    this.inventoryService.createWarehouse(this.newWh).subscribe({
      next: (wh) => {
        this.saving.set(false);
        this.newWh = { code: '', name: '', city: '', state: '', address: '', isDefault: false };
        this.success.set(`Warehouse "${wh.name}" created.`);
        this.loadWarehouses();
      },
      error: (err: HttpErrorResponse) => {
        this.saving.set(false);
        this.error.set(err.error?.message || 'Failed to create warehouse.');
      },
    });
  }

  addTransferRow(): void {
    this.transferItems.push({ variantId: '', quantity: 1 });
  }

  removeTransferRow(i: number): void {
    if (this.transferItems.length > 1) this.transferItems.splice(i, 1);
  }

  submitTransfer(): void {
    const valid = this.transferItems.filter((i) => i.variantId && i.quantity > 0);
    if (!this.fromWarehouseId || !this.toWarehouseId || !valid.length) {
      this.error.set('Select source warehouse, destination warehouse, and at least one SKU.');
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    this.success.set(null);
    this.inventoryService
      .transferStock({
        fromWarehouseId: this.fromWarehouseId,
        toWarehouseId: this.toWarehouseId,
        notes: this.transferNotes || undefined,
        idempotencyKey: `TRF-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        items: valid,
      })
      .subscribe({
        next: (entry) => {
          this.saving.set(false);
          this.transferNotes = '';
          this.transferItems = [{ variantId: '', quantity: 1 }];
          this.success.set(`Warehouse transfer ${entry.referenceNumber} completed with paired TRANSFER_OUT / TRANSFER_IN movements.`);
          this.loadWarehouses();
        },
        error: (err: HttpErrorResponse) => {
          this.saving.set(false);
          this.error.set(err.error?.message || 'Stock transfer failed.');
        },
      });
  }
}
