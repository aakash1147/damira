import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import {
  StockImportHistoryRow,
  StockImportPreviewResponse,
  Warehouse,
} from '../../../core/models/inventory.model';
import { InventoryService } from '../../../core/services/inventory.service';

@Component({
  selector: 'app-stock-import',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './stock-import.component.html',
  styleUrl: '../inventory-shared.scss',
})
export class StockImportComponent implements OnInit {
  private readonly inventoryService = inject(InventoryService);

  warehouses = signal<Warehouse[]>([]);
  warehouseId = '';
  selectedFile: File | null = null;
  preview = signal<StockImportPreviewResponse | null>(null);
  history = signal<StockImportHistoryRow[]>([]);

  uploading = signal(false);
  posting = signal(false);
  error = signal<string | null>(null);
  success = signal<string | null>(null);
  failedImportId = signal<string | null>(null);
  private idempotencyKey = '';

  ngOnInit(): void {
    this.inventoryService.listWarehouses().subscribe({
      next: (whs) => {
        this.warehouses.set(whs);
        const def = whs.find((w) => w.isDefault) || whs[0];
        if (def) this.warehouseId = def.id;
      },
    });
    this.loadHistory();
  }

  downloadTemplate(format: 'xlsx' | 'csv'): void {
    this.inventoryService.downloadImportTemplate(format).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `DAMIRA_Stock_Import_Template.${format}`;
        a.click();
        URL.revokeObjectURL(url);
      },
      error: (err: HttpErrorResponse) => this.error.set(this.errMsg(err)),
    });
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.selectedFile = file;
    this.preview.set(null);
    this.failedImportId.set(null);
    this.error.set(null);
    this.success.set(null);
    this.idempotencyKey = '';
  }

  uploadAndPreview(): void {
    if (!this.selectedFile) {
      this.error.set('Please select an Excel (.xlsx) or CSV (.csv) file.');
      return;
    }
    this.uploading.set(true);
    this.error.set(null);
    this.inventoryService.previewImport(this.selectedFile, this.warehouseId || undefined).subscribe({
      next: (res) => {
        this.preview.set(res);
        this.uploading.set(false);
      },
      error: (err: HttpErrorResponse) => {
        this.error.set(this.errMsg(err));
        this.uploading.set(false);
      },
    });
  }

  confirmImport(): void {
    const p = this.preview();
    if (!p || !this.selectedFile) return;
    if (!this.idempotencyKey) {
      this.idempotencyKey = `IMP-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    }
    this.posting.set(true);
    this.error.set(null);
    this.success.set(null);

    this.inventoryService
      .confirmImport({
        rows: p.rows,
        warehouseId: this.warehouseId || undefined,
        fileName: this.selectedFile.name,
        fileSize: this.selectedFile.size,
        idempotencyKey: this.idempotencyKey,
      })
      .subscribe({
        next: (res) => {
          this.posting.set(false);
          this.loadHistory();
          if (!res.posted) {
            this.failedImportId.set(res.importId);
            this.error.set(res.message);
            return;
          }
          this.preview.set(null);
          this.selectedFile = null;
          this.idempotencyKey = '';
          this.success.set(res.message);
        },
        error: (err: HttpErrorResponse) => {
          this.posting.set(false);
          this.error.set(this.errMsg(err));
        },
      });
  }

  downloadErrorReport(importId: string): void {
    this.inventoryService.downloadImportErrorReport(importId).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `DAMIRA_Stock_Import_Errors_${importId}.xlsx`;
        a.click();
        URL.revokeObjectURL(url);
      },
    });
  }

  loadHistory(): void {
    this.inventoryService.getImportHistory().subscribe({
      next: (res) => this.history.set(res.data),
    });
  }

  private errMsg(err: HttpErrorResponse): string {
    const msg = err.error?.message;
    return Array.isArray(msg) ? msg.join(', ') : msg || 'Stock import failed.';
  }
}
