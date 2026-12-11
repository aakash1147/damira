import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { HasUnsavedChanges } from '../../../core/guards/unsaved-changes.guard';
import { StockCountRecord, Warehouse } from '../../../core/models/inventory.model';
import { ProductCategory } from '../../../core/models/product.model';
import { InventoryService } from '../../../core/services/inventory.service';
import { ProductsService } from '../../../core/services/products.service';

@Component({
  selector: 'app-physical-stock-count',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './physical-stock-count.component.html',
  styleUrl: '../inventory-shared.scss',
})
export class PhysicalStockCountComponent implements OnInit, HasUnsavedChanges {
  private readonly inventoryService = inject(InventoryService);
  private readonly productsService = inject(ProductsService);

  sessions = signal<StockCountRecord[]>([]);
  activeSession = signal<StockCountRecord | null>(null);
  warehouses = signal<Warehouse[]>([]);
  categories = signal<ProductCategory[]>([]);

  loading = signal(false);
  saving = signal(false);
  error = signal<string | null>(null);
  success = signal<string | null>(null);
  createModalOpen = signal(false);

  newTitle = '';
  newWarehouseId = '';
  newCategoryId = '';
  newNotes = '';
  search = signal('');
  dirty = signal(false);

  private localCounts = signal<Map<string, { countedStock: number | null; notes: string }>>(new Map());

  filteredItems = computed(() => {
    const s = this.activeSession();
    if (!s?.items) return [];
    const term = this.search().trim().toLowerCase();
    return s.items.filter(
      (i) =>
        !term ||
        i.variant.sku.toLowerCase().includes(term) ||
        i.variant.product.name.toLowerCase().includes(term) ||
        i.variant.name.toLowerCase().includes(term),
    );
  });

  varianceStats = computed(() => {
    const items = this.activeSession()?.items || [];
    let counted = 0;
    let matched = 0;
    let changed = 0;
    for (const item of items) {
      const local = this.localCounts().get(item.variantId);
      const val = local ? local.countedStock : item.countedStock;
      if (val !== null && val !== undefined) {
        counted += 1;
        if (val === item.systemStock) matched += 1;
        else changed += 1;
      }
    }
    return { total: items.length, counted, matched, changed };
  });

  ngOnInit(): void {
    this.inventoryService.listWarehouses().subscribe({
      next: (whs) => {
        this.warehouses.set(whs);
        const def = whs.find((w) => w.isDefault) || whs[0];
        if (def) this.newWarehouseId = def.id;
      },
    });
    this.productsService.getCategories().subscribe({
      next: (cats) => this.categories.set(cats),
    });
    this.loadSessions();
  }

  hasUnsavedChanges(): boolean {
    return this.dirty() && !this.saving();
  }

  loadSessions(): void {
    this.loading.set(true);
    this.inventoryService.listStockCounts({ page: 1, limit: 30 }).subscribe({
      next: (res) => {
        this.sessions.set(res.data);
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.error.set(this.errMsg(err));
        this.loading.set(false);
      },
    });
  }

  createSession(): void {
    if (!this.newTitle.trim()) {
      this.error.set('Please enter a Stock Count session title.');
      return;
    }
    this.saving.set(true);
    this.inventoryService
      .createStockCount({
        title: this.newTitle.trim(),
        warehouseId: this.newWarehouseId || undefined,
        categoryId: this.newCategoryId || undefined,
        notes: this.newNotes || undefined,
      })
      .subscribe({
        next: (session) => {
          this.saving.set(false);
          this.createModalOpen.set(false);
          this.newTitle = '';
          this.newNotes = '';
          this.openSession(session.id);
          this.loadSessions();
        },
        error: (err: HttpErrorResponse) => {
          this.saving.set(false);
          this.error.set(this.errMsg(err));
        },
      });
  }

  openSession(id: string): void {
    this.loading.set(true);
    this.error.set(null);
    this.inventoryService.getStockCount(id).subscribe({
      next: (s) => {
        this.activeSession.set(s);
        const map = new Map<string, { countedStock: number | null; notes: string }>();
        for (const item of s.items || []) {
          map.set(item.variantId, {
            countedStock: item.countedStock,
            notes: item.notes || '',
          });
        }
        this.localCounts.set(map);
        this.dirty.set(false);
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.error.set(this.errMsg(err));
        this.loading.set(false);
      },
    });
  }

  getCounted(variantId: string): number | null {
    return this.localCounts().get(variantId)?.countedStock ?? null;
  }

  setCounted(variantId: string, val: string | number | null): void {
    const next = new Map(this.localCounts());
    const cur = next.get(variantId) || { countedStock: null, notes: '' };
    cur.countedStock =
      val === '' || val === null || val === undefined ? null : Math.max(0, Math.trunc(Number(val)));
    next.set(variantId, cur);
    this.localCounts.set(next);
    this.dirty.set(true);
  }

  getVariance(variantId: string, systemStock: number): number | null {
    const counted = this.getCounted(variantId);
    if (counted === null || counted === undefined) return null;
    return counted - systemStock;
  }

  saveLines(submit = false): void {
    const s = this.activeSession();
    if (!s) return;
    this.saving.set(true);
    this.error.set(null);
    const items = Array.from(this.localCounts().entries()).map(([variantId, val]) => ({
      variantId,
      countedStock: val.countedStock,
      notes: val.notes || undefined,
    }));

    this.inventoryService.saveStockCountItems(s.id, { items, submit }).subscribe({
      next: (updated) => {
        this.saving.set(false);
        this.dirty.set(false);
        this.activeSession.set(updated);
        this.success.set(submit ? 'Stock count submitted for approval.' : 'Count progress saved.');
        this.loadSessions();
      },
      error: (err: HttpErrorResponse) => {
        this.saving.set(false);
        this.error.set(this.errMsg(err));
      },
    });
  }

  approveAndPost(): void {
    const s = this.activeSession();
    if (!s) return;
    if (
      !confirm(
        `Approve stock count ${s.countNumber} and post ${this.varianceStats().changed} variance(s) to the inventory ledger? Zero-variance rows will not create movements.`,
      )
    ) {
      return;
    }

    this.saving.set(true);
    const items = Array.from(this.localCounts().entries()).map(([variantId, val]) => ({
      variantId,
      countedStock: val.countedStock,
      notes: val.notes || undefined,
    }));

    this.inventoryService.saveStockCountItems(s.id, { items, submit: true }).subscribe({
      next: () => {
        this.inventoryService.approveStockCount(s.id).subscribe({
          next: (approved) => {
            this.saving.set(false);
            this.dirty.set(false);
            this.activeSession.set(approved);
            this.success.set(
              `Stock count ${approved.countNumber} approved and reconciled into inventory ledger.`,
            );
            this.loadSessions();
          },
          error: (err: HttpErrorResponse) => {
            this.saving.set(false);
            this.error.set(this.errMsg(err));
          },
        });
      },
      error: (err: HttpErrorResponse) => {
        this.saving.set(false);
        this.error.set(this.errMsg(err));
      },
    });
  }

  private errMsg(err: HttpErrorResponse): string {
    const msg = err.error?.message;
    return Array.isArray(msg) ? msg.join(', ') : msg || 'Physical stock count error.';
  }
}
