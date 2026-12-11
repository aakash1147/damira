import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { StockMovementRecord, Warehouse } from '../../../core/models/inventory.model';
import { AuthService } from '../../../core/services/auth.service';
import { InventoryService } from '../../../core/services/inventory.service';

@Component({
  selector: 'app-stock-movements',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './stock-movements.component.html',
  styleUrl: '../inventory-shared.scss',
})
export class StockMovementHistoryComponent implements OnInit {
  private readonly inventoryService = inject(InventoryService);
  private readonly route = inject(ActivatedRoute);
  private readonly authService = inject(AuthService);

  movements = signal<StockMovementRecord[]>([]);
  warehouses = signal<Warehouse[]>([]);
  selectedMovement = signal<StockMovementRecord | null>(null);
  loading = signal(false);
  error = signal<string | null>(null);

  search = '';
  sku = '';
  referenceNumber = '';
  warehouseId = '';
  movementType = '';
  startDate = '';
  endDate = '';

  page = signal(1);
  totalPages = signal(1);
  total = signal(0);

  readonly movementTypes = [
    'OPENING_STOCK',
    'PURCHASE_RECEIPT',
    'PRODUCTION',
    'ORDER_DISPATCH',
    'ORDER_CANCELLATION',
    'CUSTOMER_RETURN',
    'ADJUSTMENT',
    'DAMAGE',
    'EXPIRED',
    'TRANSFER_IN',
    'TRANSFER_OUT',
    'REVERSAL',
  ];

  ngOnInit(): void {
    const skuParam = this.route.snapshot.queryParamMap.get('sku');
    if (skuParam) this.sku = skuParam;

    this.inventoryService.listWarehouses().subscribe({
      next: (whs) => this.warehouses.set(whs),
    });
    this.loadMovements();
  }

  loadMovements(): void {
    this.loading.set(true);
    this.error.set(null);
    this.inventoryService
      .getMovements({
        page: this.page(),
        limit: 25,
        search: this.search.trim() || undefined,
        sku: this.sku.trim() || undefined,
        referenceNumber: this.referenceNumber.trim() || undefined,
        warehouseId: this.warehouseId || undefined,
        movementType: this.movementType || undefined,
        startDate: this.startDate || undefined,
        endDate: this.endDate || undefined,
      })
      .subscribe({
        next: (res) => {
          this.movements.set(res.data);
          this.total.set(res.meta.total);
          this.totalPages.set(Math.max(1, res.meta.totalPages));
          this.loading.set(false);
        },
        error: (err: HttpErrorResponse) => {
          this.error.set(err.error?.message || 'Failed to load stock movements.');
          this.loading.set(false);
        },
      });
  }

  exportMovements(format: 'csv' | 'excel'): void {
    this.inventoryService
      .exportReport('MOVEMENT', format, {
        warehouseId: this.warehouseId || undefined,
        startDate: this.startDate || undefined,
        endDate: this.endDate || undefined,
        search: (this.sku || this.search).trim() || undefined,
      })
      .subscribe({
        next: (blob) => {
          const url = URL.createObjectURL(blob);
          const a = document.createElement('a');
          a.href = url;
          a.download = `DAMIRA_Stock_Movements_${Date.now()}.${format === 'csv' ? 'csv' : 'xlsx'}`;
          a.click();
          URL.revokeObjectURL(url);
        },
      });
  }

  canExport(): boolean {
    return this.authService.hasPermission('INVENTORY', 'EXPORT');
  }
}
