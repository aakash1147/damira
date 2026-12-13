import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterModule } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import {
  GroupedOrderPreview,
  OrderImportHistoryRecord,
  OrderImportResult,
  OrderImportService,
  ParsedOrderImportRow,
} from '../../../core/services/order-import.service';

@Component({
  selector: 'app-order-import',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
    MatSnackBarModule,
  ],
  templateUrl: './order-import.component.html',
  styleUrl: './order-import.component.scss',
})
export class OrderImportComponent implements OnInit {
  private readonly orderImportService = inject(OrderImportService);
  private readonly snackBar = inject(MatSnackBar);

  currentStep = signal<number>(1);
  isLoading = signal<boolean>(false);
  isImporting = signal<boolean>(false);

  selectedFile: File | null = null;
  previewRows = signal<ParsedOrderImportRow[]>([]);
  groupedOrders = signal<GroupedOrderPreview[]>([]);
  totalRows = signal<number>(0);
  totalOrders = signal<number>(0);
  validCount = signal<number>(0);
  errorCount = signal<number>(0);

  importResult = signal<OrderImportResult | null>(null);
  importHistory = signal<OrderImportHistoryRecord[]>([]);

  ngOnInit(): void {
    this.loadHistory();
  }

  loadHistory(): void {
    this.orderImportService.getHistory().subscribe({
      next: (res) => this.importHistory.set(res.data || []),
    });
  }

  downloadTemplate(format: 'xlsx' | 'csv'): void {
    this.orderImportService.downloadTemplate(format).subscribe((blob) => {
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `DAMIRA_Order_Import_Template.${format}`;
      a.click();
      window.URL.revokeObjectURL(url);
    });
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.selectedFile = file;
    this.isLoading.set(true);
    this.orderImportService.preview(file).subscribe({
      next: (res) => {
        this.previewRows.set(res.rows || []);
        this.groupedOrders.set(res.groupedOrders || []);
        this.totalRows.set(res.totalRows || 0);
        this.totalOrders.set(res.totalOrders || 0);
        this.validCount.set(res.validCount || 0);
        this.errorCount.set(res.errorCount || 0);
        this.isLoading.set(false);
        this.currentStep.set(2);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.snackBar.open(err.error?.message || 'Failed to parse uploaded file.', 'Dismiss', { duration: 4000 });
      },
    });
  }

  confirmImport(): void {
    this.isImporting.set(true);
    this.orderImportService
      .confirm({
        rows: this.previewRows(),
        fileName: this.selectedFile?.name || 'bulk_orders.xlsx',
        fileSize: this.selectedFile?.size || 0,
      })
      .subscribe({
        next: (res) => {
          this.importResult.set(res);
          this.isImporting.set(false);
          this.currentStep.set(3);
          this.loadHistory();
          this.snackBar.open(`Imported ${res.createdOrdersCount} order(s) successfully.`, 'OK', { duration: 3500 });
        },
        error: (err) => {
          this.isImporting.set(false);
          this.snackBar.open(err.error?.message || 'Bulk order import failed.', 'Dismiss', { duration: 4000 });
        },
      });
  }

  downloadErrorReport(importId?: string): void {
    if (!importId) return;
    this.orderImportService.downloadErrorReport(importId).subscribe((blob) => {
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `DAMIRA_Order_Import_Errors_${importId}.xlsx`;
      a.click();
      window.URL.revokeObjectURL(url);
    });
  }

  resetWizard(): void {
    this.selectedFile = null;
    this.previewRows.set([]);
    this.groupedOrders.set([]);
    this.importResult.set(null);
    this.currentStep.set(1);
  }
}
