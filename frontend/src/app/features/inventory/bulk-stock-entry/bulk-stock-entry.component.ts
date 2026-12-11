import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { HasUnsavedChanges } from '../../../core/guards/unsaved-changes.guard';
import {
  SkuStockRow,
  StockEntryRecord,
  StockEntryType,
  Warehouse,
} from '../../../core/models/inventory.model';
import { ProductCategory } from '../../../core/models/product.model';
import { AuthService } from '../../../core/services/auth.service';
import { InventoryService } from '../../../core/services/inventory.service';
import { ProductsService } from '../../../core/services/products.service';

interface DraftBulkRow {
  variantId: string;
  productName: string;
  variantName: string;
  sku: string;
  currentStock: number;
  enteredQuantity: number | null;
  selected: boolean;
  batchTrackingEnabled: boolean;
  batchNumber: string;
  manufacturingDate: string;
  expiryDate: string;
  notes: string;
}

@Component({
  selector: 'app-bulk-stock-entry',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, RouterModule],
  templateUrl: './bulk-stock-entry.component.html',
  styleUrl: '../inventory-shared.scss',
})
export class BulkStockEntryComponent implements OnInit, HasUnsavedChanges {
  private readonly fb = inject(FormBuilder);
  private readonly inventoryService = inject(InventoryService);
  private readonly productsService = inject(ProductsService);
  private readonly authService = inject(AuthService);

  headerForm!: FormGroup;
  currentUser = this.authService.currentUser;

  activeTab = signal<'ENTRY' | 'HISTORY'>('ENTRY');
  editingEntryId = signal<string | null>(null);
  editingReference = signal<string | null>(null);

  warehouses = signal<Warehouse[]>([]);
  categories = signal<ProductCategory[]>([]);
  visibleRows = signal<SkuStockRow[]>([]);
  entriesHistory = signal<StockEntryRecord[]>([]);
  selectedEntryDetail = signal<StockEntryRecord | null>(null);

  loading = signal(false);
  saving = signal(false);
  error = signal<string | null>(null);
  success = signal<string | null>(null);
  previewOpen = signal(false);
  confirmPostOpen = signal(false);

  // Filters
  search = '';
  categoryId = '';
  quickFilter: 'ALL' | 'ZERO_STOCK' | 'LOW_STOCK' | 'OUT_OF_STOCK' | 'SELECTED' = 'ALL';
  page = signal(1);
  totalPages = signal(1);
  total = signal(0);

  // Persistent map preserving entered quantities across search/filter/page navigation
  private draftMap = signal<Map<string, DraftBulkRow>>(new Map());
  private submitIdempotencyKey = '';
  reverseTarget = signal<StockEntryRecord | null>(null);
  reverseReason = '';

  readonly entryTypes: { value: StockEntryType; label: string; mode: 'SET_ACTUAL' | 'DELTA' }[] = [
    { value: 'OPENING_STOCK', label: 'Opening Stock (Initial Inventory)', mode: 'SET_ACTUAL' },
    { value: 'PURCHASE_STOCK', label: 'Purchase Stock (Add Received Qty)', mode: 'DELTA' },
    { value: 'PRODUCTION_STOCK', label: 'Production Stock (Add Produced Qty)', mode: 'DELTA' },
    { value: 'STOCK_ADJUSTMENT', label: 'Stock Adjustment (Set New Quantity)', mode: 'SET_ACTUAL' },
    { value: 'CUSTOMER_RETURN', label: 'Customer Return (Add Usable Qty)', mode: 'DELTA' },
    { value: 'OTHER_ADDITION', label: 'Other Stock Addition (Add Qty)', mode: 'DELTA' },
  ];

  // Computed list of modified or selected rows for Preview & Posting
  entryTypeSignal = signal<StockEntryType>('OPENING_STOCK');

  modifiedRows = computed(() => {
    const entryType = this.entryTypeSignal();
    const isDeltaMode = this.isDeltaEntryType(entryType);
    const items: (DraftBulkRow & { newQuantity: number; change: number })[] = [];

    for (const row of this.draftMap().values()) {
      if (row.enteredQuantity === null || row.enteredQuantity === undefined || Number.isNaN(row.enteredQuantity)) {
        continue;
      }
      const newQuantity = isDeltaMode
        ? row.currentStock + row.enteredQuantity
        : row.enteredQuantity;
      const change = newQuantity - row.currentStock;
      if (change !== 0 || row.selected) {
        items.push({ ...row, newQuantity, change });
      }
    }
    return items;
  });

  changedRowsOnly = computed(() => this.modifiedRows().filter((r) => r.change !== 0));

  ngOnInit(): void {
    this.headerForm = this.fb.group({
      entryDate: [new Date().toISOString().slice(0, 10), Validators.required],
      entryType: ['OPENING_STOCK', Validators.required],
      warehouseId: ['', Validators.required],
      supplierName: [''],
      externalReference: [''],
      notes: [''],
    });

    this.headerForm.get('entryType')?.valueChanges.subscribe((val) => {
      if (val) this.entryTypeSignal.set(val as StockEntryType);
    });

    this.productsService.getCategories().subscribe({
      next: (cats) => this.categories.set(cats),
    });

    this.inventoryService.listWarehouses().subscribe({
      next: (whs) => {
        this.warehouses.set(whs);
        const def = whs.find((w) => w.isDefault) || whs[0];
        if (def && !this.headerForm.get('warehouseId')?.value) {
          this.headerForm.patchValue({ warehouseId: def.id });
        }
        this.loadSkus();
      },
      error: (err: HttpErrorResponse) => this.error.set(this.errMsg(err)),
    });

    this.loadEntriesHistory();
  }

  hasUnsavedChanges(): boolean {
    return this.changedRowsOnly().length > 0 && !this.saving();
  }

  isDeltaEntryType(type: StockEntryType): boolean {
    return (
      type === 'PURCHASE_STOCK' ||
      type === 'PRODUCTION_STOCK' ||
      type === 'CUSTOMER_RETURN' ||
      type === 'OTHER_ADDITION'
    );
  }

  currentEntryMode(): 'SET_ACTUAL' | 'DELTA' {
    const t = (this.headerForm?.get('entryType')?.value || 'OPENING_STOCK') as StockEntryType;
    return this.isDeltaEntryType(t) ? 'DELTA' : 'SET_ACTUAL';
  }

  loadSkus(): void {
    const whId = this.headerForm.get('warehouseId')?.value || undefined;
    if (this.quickFilter === 'SELECTED') {
      // Filter directly from draftMap so selected/modified rows are visible regardless of server page
      const selectedIds = new Set(this.modifiedRows().map((r) => r.variantId));
      this.inventoryService
        .getStockList({
          page: 1,
          limit: 500,
          search: this.search.trim() || undefined,
          categoryId: this.categoryId || undefined,
          warehouseId: whId,
        })
        .subscribe({
          next: (res) => {
            const list = res.data.filter((r) => selectedIds.has(r.variantId));
            this.visibleRows.set(list);
            this.total.set(list.length);
            this.totalPages.set(1);
          },
        });
      return;
    }

    this.loading.set(true);
    this.inventoryService
      .getStockList({
        page: this.page(),
        limit: 50,
        search: this.search.trim() || undefined,
        categoryId: this.categoryId || undefined,
        warehouseId: whId,
        stockStatus:
          this.quickFilter === 'ALL'
            ? 'ALL'
            : this.quickFilter,
      })
      .subscribe({
        next: (res) => {
          this.visibleRows.set(res.data);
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

  onWarehouseChanged(): void {
    // Refresh stock balances for the new warehouse while keeping entered values updated with new currentStock
    this.page.set(1);
    this.loadSkus();
  }

  setQuickFilter(f: typeof this.quickFilter): void {
    this.quickFilter = f;
    this.page.set(1);
    this.loadSkus();
  }

  getRowState(row: SkuStockRow): DraftBulkRow {
    const existing = this.draftMap().get(row.variantId);
    if (existing) {
      return { ...existing, currentStock: row.onHandStock };
    }
    return {
      variantId: row.variantId,
      productName: row.productName,
      variantName: row.variantName,
      sku: row.sku,
      currentStock: row.onHandStock,
      enteredQuantity: null,
      selected: false,
      batchTrackingEnabled: row.batchTrackingEnabled,
      batchNumber: '',
      manufacturingDate: '',
      expiryDate: '',
      notes: '',
    };
  }

  onQuantityInput(row: SkuStockRow, rawVal: string | number | null): void {
    const nextMap = new Map(this.draftMap());
    const state = this.getRowState(row);
    if (rawVal === '' || rawVal === null || rawVal === undefined) {
      state.enteredQuantity = null;
      state.selected = false;
    } else {
      const parsed = Math.max(0, Math.trunc(Number(rawVal)));
      state.enteredQuantity = Number.isFinite(parsed) ? parsed : null;
      const newQty =
        this.currentEntryMode() === 'DELTA'
          ? row.onHandStock + (state.enteredQuantity ?? 0)
          : (state.enteredQuantity ?? row.onHandStock);
      state.selected = newQty !== row.onHandStock;
    }
    nextMap.set(row.variantId, state);
    this.draftMap.set(nextMap);
    this.submitIdempotencyKey = '';
  }

  onRowFieldChange(
    row: SkuStockRow,
    field: 'selected' | 'batchNumber' | 'manufacturingDate' | 'expiryDate' | 'notes',
    value: boolean | string,
  ): void {
    const nextMap = new Map(this.draftMap());
    const state = this.getRowState(row);
    (state as unknown as Record<string, unknown>)[field] = value;
    nextMap.set(row.variantId, state);
    this.draftMap.set(nextMap);
  }

  computeRowNewQty(row: SkuStockRow): number | null {
    const state = this.draftMap().get(row.variantId);
    if (!state || state.enteredQuantity === null) return null;
    return this.currentEntryMode() === 'DELTA'
      ? row.onHandStock + state.enteredQuantity
      : state.enteredQuantity;
  }

  computeRowChange(row: SkuStockRow): number {
    const newQty = this.computeRowNewQty(row);
    if (newQty === null) return 0;
    return newQty - row.onHandStock;
  }

  focusNextQuantityInput(index: number): void {
    const inputs = document.querySelectorAll<HTMLInputElement>('[data-bulk-qty-input="true"]');
    if (index + 1 < inputs.length) {
      inputs[index + 1].focus();
      inputs[index + 1].select();
    }
  }

  selectAllVisible(): void {
    const nextMap = new Map(this.draftMap());
    for (const row of this.visibleRows()) {
      const state = this.getRowState(row);
      state.selected = true;
      if (state.enteredQuantity === null) {
        state.enteredQuantity = this.currentEntryMode() === 'DELTA' ? 0 : row.onHandStock;
      }
      nextMap.set(row.variantId, state);
    }
    this.draftMap.set(nextMap);
  }

  clearSelection(): void {
    const nextMap = new Map(this.draftMap());
    for (const [k, v] of nextMap.entries()) {
      nextMap.set(k, { ...v, selected: false });
    }
    this.draftMap.set(nextMap);
  }

  resetChanges(): void {
    if (this.changedRowsOnly().length > 0 && !confirm('Discard all entered stock quantities?')) return;
    this.draftMap.set(new Map());
    this.editingEntryId.set(null);
    this.editingReference.set(null);
    this.error.set(null);
    this.success.set(null);
  }

  openPreview(): void {
    if (!this.changedRowsOnly().length) {
      this.error.set('Enter new quantities for at least one SKU (changed rows only) before previewing.');
      return;
    }
    this.error.set(null);
    this.previewOpen.set(true);
  }

  requestPostConfirmation(): void {
    if (!this.changedRowsOnly().length) {
      this.error.set('No changed stock quantities to post. Unchanged rows do not generate transactions.');
      return;
    }
    this.error.set(null);
    this.confirmPostOpen.set(true);
  }

  submitEntry(postImmediately: boolean): void {
    const itemsToPost = this.changedRowsOnly();
    if (!itemsToPost.length) {
      this.error.set('Please enter at least one changed quantity before saving.');
      return;
    }
    if (this.headerForm.invalid) {
      this.headerForm.markAllAsTouched();
      this.error.set('Please complete required entry header fields.');
      return;
    }

    this.saving.set(true);
    this.error.set(null);
    this.success.set(null);

    if (!this.submitIdempotencyKey) {
      this.submitIdempotencyKey = `BULK-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    }

    const header = this.headerForm.value;
    const mode = this.currentEntryMode();
    const payload = {
      entryType: header.entryType,
      entryDate: header.entryDate,
      warehouseId: header.warehouseId,
      supplierName: header.supplierName || undefined,
      externalReference: header.externalReference || undefined,
      notes: header.notes || undefined,
      idempotencyKey: postImmediately ? this.submitIdempotencyKey : undefined,
      postImmediately,
      items: itemsToPost.map((r) => ({
        variantId: r.variantId,
        adjustmentMode: mode,
        enteredQuantity: r.enteredQuantity!,
        notes: r.notes || undefined,
        batchNumber: r.batchNumber || undefined,
        manufacturingDate: r.manufacturingDate || undefined,
        expiryDate: r.expiryDate || undefined,
      })),
    };

    const existingDraftId = this.editingEntryId();
    const request$ = existingDraftId
      ? postImmediately
        ? this.inventoryService.updateStockEntry(existingDraftId, payload)
        : this.inventoryService.updateStockEntry(existingDraftId, payload)
      : this.inventoryService.createStockEntry(payload);

    request$.subscribe({
      next: (entry) => {
        if (existingDraftId && postImmediately && entry.status === 'DRAFT') {
          this.inventoryService.postStockEntry(entry.id).subscribe({
            next: (posted) => this.handleEntrySaved(posted, true),
            error: (err: HttpErrorResponse) => {
              this.saving.set(false);
              this.confirmPostOpen.set(false);
              this.error.set(this.errMsg(err));
            },
          });
        } else {
          this.handleEntrySaved(entry, postImmediately);
        }
      },
      error: (err: HttpErrorResponse) => {
        this.saving.set(false);
        this.confirmPostOpen.set(false);
        this.error.set(this.errMsg(err));
      },
    });
  }

  private handleEntrySaved(entry: StockEntryRecord, posted: boolean): void {
    this.saving.set(false);
    this.confirmPostOpen.set(false);
    this.previewOpen.set(false);
    this.draftMap.set(new Map());
    this.editingEntryId.set(null);
    this.editingReference.set(null);
    this.submitIdempotencyKey = '';
    this.success.set(
      posted
        ? `Stock Entry ${entry.referenceNumber} posted successfully. All SKU balances and movements updated.`
        : `Draft Stock Entry ${entry.referenceNumber} saved.`,
    );
    this.loadSkus();
    this.loadEntriesHistory();
  }

  loadEntriesHistory(): void {
    this.inventoryService.listStockEntries({ page: 1, limit: 30 }).subscribe({
      next: (res) => this.entriesHistory.set(res.data),
    });
  }

  resumeDraft(entry: StockEntryRecord): void {
    this.inventoryService.getStockEntry(entry.id).subscribe({
      next: (full) => {
        this.editingEntryId.set(full.id);
        this.editingReference.set(full.referenceNumber);
        this.headerForm.patchValue({
          entryDate: full.entryDate.slice(0, 10),
          entryType: full.entryType,
          warehouseId: full.warehouseId,
          supplierName: full.supplierName || '',
          externalReference: full.externalReference || '',
          notes: full.notes || '',
        });
        const nextMap = new Map<string, DraftBulkRow>();
        for (const item of full.items || []) {
          nextMap.set(item.variantId, {
            variantId: item.variantId,
            productName: item.variant.product.name,
            variantName: item.variant.name,
            sku: item.variant.sku,
            currentStock: item.previousQuantity,
            enteredQuantity: item.enteredQuantity,
            selected: true,
            batchTrackingEnabled: false,
            batchNumber: item.batchNumber || '',
            manufacturingDate: item.manufacturingDate?.slice(0, 10) || '',
            expiryDate: item.expiryDate?.slice(0, 10) || '',
            notes: item.notes || '',
          });
        }
        this.draftMap.set(nextMap);
        this.activeTab.set('ENTRY');
        this.loadSkus();
      },
    });
  }

  viewEntryDetail(entry: StockEntryRecord): void {
    this.inventoryService.getStockEntry(entry.id).subscribe({
      next: (full) => this.selectedEntryDetail.set(full),
    });
  }

  openReverseModal(entry: StockEntryRecord): void {
    this.reverseTarget.set(entry);
    this.reverseReason = '';
  }

  confirmReverse(): void {
    const target = this.reverseTarget();
    if (!target || !this.reverseReason.trim()) return;
    this.saving.set(true);
    this.inventoryService.reverseStockEntry(target.id, this.reverseReason.trim()).subscribe({
      next: (reversed) => {
        this.saving.set(false);
        this.reverseTarget.set(null);
        this.success.set(`Stock Entry ${reversed.referenceNumber} reversed via compensating movements.`);
        this.loadEntriesHistory();
        this.loadSkus();
      },
      error: (err: HttpErrorResponse) => {
        this.saving.set(false);
        this.error.set(this.errMsg(err));
      },
    });
  }

  can(action: string): boolean {
    return this.authService.hasPermission('INVENTORY', action);
  }

  private errMsg(err: HttpErrorResponse): string {
    const msg = err.error?.message;
    return Array.isArray(msg) ? msg.join(', ') : msg || 'Stock entry operation failed.';
  }
}
