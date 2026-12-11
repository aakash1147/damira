import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormBuilder, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { SkuStockRow, StockMovementRecord, Warehouse } from '../../../core/models/inventory.model';
import { InventoryService } from '../../../core/services/inventory.service';

@Component({
  selector: 'app-stock-adjustment',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, RouterModule],
  templateUrl: './stock-adjustment.component.html',
  styleUrl: '../inventory-shared.scss',
})
export class StockAdjustmentComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly inventoryService = inject(InventoryService);
  private readonly route = inject(ActivatedRoute);

  form!: FormGroup;
  warehouses = signal<Warehouse[]>([]);
  skuOptions = signal<SkuStockRow[]>([]);
  selectedSku = signal<{
    variantId: string;
    productName: string;
    variantName: string;
    sku: string;
    onHandStock: number;
    reservedStock: number;
    availableStock: number;
    damagedStock: number;
    expiredStock: number;
    batchTrackingEnabled: boolean;
    recentMovements: StockMovementRecord[];
  } | null>(null);

  skuSearch = '';
  loading = signal(false);
  saving = signal(false);
  error = signal<string | null>(null);
  success = signal<string | null>(null);
  confirmOpen = signal(false);
  private idempotencyKey = '';

  readonly reasons = [
    'Physical Stock Correction',
    'Damaged Stock',
    'Expired Stock',
    'Missing Stock',
    'Internal Use',
    'Customer Return',
    'Production',
    'Other',
  ];

  readonly methods = [
    { value: 'SET_ACTUAL', label: 'Set Actual Quantity (Physical Count)' },
    { value: 'INCREASE', label: 'Add / Increase Stock' },
    { value: 'DECREASE', label: 'Remove / Decrease Stock' },
    { value: 'MARK_DAMAGED', label: 'Mark as Damaged Stock' },
    { value: 'MARK_EXPIRED', label: 'Mark as Expired Stock' },
  ];

  formQuantity = signal<number>(0);
  formMethod = signal<string>('SET_ACTUAL');

  previewResult = computed(() => {
    const sku = this.selectedSku();
    if (!sku) return { prev: 0, delta: 0, next: 0 };
    const prev = sku.onHandStock;
    const qty = Number(this.formQuantity() || 0);
    const method = this.formMethod();
    let delta = 0;
    if (method === 'SET_ACTUAL') delta = qty - prev;
    else if (method === 'INCREASE') delta = Math.abs(qty);
    else delta = -Math.abs(qty);
    return { prev, delta, next: prev + delta };
  });

  ngOnInit(): void {
    this.form = this.fb.group({
      variantId: ['', Validators.required],
      warehouseId: ['', Validators.required],
      method: ['SET_ACTUAL', Validators.required],
      quantity: [0, [Validators.required, Validators.min(0)]],
      reason: ['Physical Stock Correction', Validators.required],
      notes: [''],
      batchNumber: [''],
      manufacturingDate: [''],
      expiryDate: [''],
    });

    this.form.valueChanges.subscribe((val) => {
      this.formQuantity.set(Number(val.quantity ?? 0));
      this.formMethod.set(val.method || 'SET_ACTUAL');
      this.idempotencyKey = '';
    });

    this.inventoryService.listWarehouses().subscribe({
      next: (whs) => {
        this.warehouses.set(whs);
        const def = whs.find((w) => w.isDefault) || whs[0];
        if (def) this.form.patchValue({ warehouseId: def.id });

        const variantId = this.route.snapshot.queryParamMap.get('variantId');
        if (variantId) {
          this.selectSkuById(variantId);
        }
      },
    });
    this.searchSkus();
  }

  searchSkus(): void {
    this.inventoryService
      .getStockList({ page: 1, limit: 40, search: this.skuSearch.trim() || undefined })
      .subscribe({
        next: (res) => this.skuOptions.set(res.data),
      });
  }

  selectSkuById(variantId: string): void {
    if (!variantId) return;
    this.loading.set(true);
    this.error.set(null);
    const whId = this.form.get('warehouseId')?.value || undefined;
    this.inventoryService.getSkuDetail(variantId, whId).subscribe({
      next: (detail) => {
        this.selectedSku.set(detail);
        this.form.patchValue({
          variantId: detail.variantId,
          quantity: this.form.get('method')?.value === 'SET_ACTUAL' ? detail.onHandStock : 0,
        });
        this.idempotencyKey = '';
        this.loading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.error.set(this.errMsg(err));
        this.loading.set(false);
      },
    });
  }

  onWarehouseChange(): void {
    const vId = this.form.get('variantId')?.value;
    if (vId) this.selectSkuById(vId);
  }

  requestConfirmation(): void {
    if (this.form.invalid || !this.selectedSku()) {
      this.form.markAllAsTouched();
      this.error.set('Please select a SKU, valid quantity, and adjustment reason.');
      return;
    }
    const { delta } = this.previewResult();
    if (delta === 0) {
      this.error.set('Resulting stock change is 0. Adjust quantity before posting.');
      return;
    }
    const prev = this.selectedSku()!.onHandStock;
    const isLarge = Math.abs(delta) >= 50 || (prev > 0 && Math.abs(delta) / prev >= 0.25);
    if (isLarge && !String(this.form.get('notes')?.value || '').trim()) {
      this.error.set('Notes are required for large adjustments (50+ units or >=25% change).');
      return;
    }
    this.error.set(null);
    this.confirmOpen.set(true);
  }

  confirmPost(): void {
    if (!this.idempotencyKey) {
      this.idempotencyKey = `ADJ-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    }
    this.saving.set(true);
    this.error.set(null);
    this.success.set(null);

    const v = this.form.value;
    this.inventoryService
      .adjustSingleSku({
        variantId: v.variantId,
        warehouseId: v.warehouseId,
        method: v.method,
        quantity: Number(v.quantity),
        reason: v.reason,
        notes: v.notes || undefined,
        batchNumber: v.batchNumber || undefined,
        manufacturingDate: v.manufacturingDate || undefined,
        expiryDate: v.expiryDate || undefined,
        idempotencyKey: this.idempotencyKey,
      })
      .subscribe({
        next: (entry) => {
          this.saving.set(false);
          this.confirmOpen.set(false);
          this.idempotencyKey = '';
          this.success.set(`Stock adjustment posted (${entry.referenceNumber}).`);
          this.selectSkuById(v.variantId);
          this.searchSkus();
        },
        error: (err: HttpErrorResponse) => {
          this.saving.set(false);
          this.confirmOpen.set(false);
          this.error.set(this.errMsg(err));
        },
      });
  }

  private errMsg(err: HttpErrorResponse): string {
    const msg = err.error?.message;
    return Array.isArray(msg) ? msg.join(', ') : msg || 'Adjustment failed.';
  }
}
