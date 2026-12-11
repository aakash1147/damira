import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  PaginatedResult,
  SkuStockRow,
  StockBatchRecord,
  StockBatchStatus,
  StockCountRecord,
  StockEntryRecord,
  StockImportHistoryRow,
  StockImportPreviewResponse,
  StockMovementRecord,
  StockOverview,
  StockReportResponse,
  StockReportType,
  Warehouse,
} from '../models/inventory.model';

@Injectable({ providedIn: 'root' })
export class InventoryService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/inventory`;

  getOverview(warehouseId?: string): Observable<StockOverview> {
    let params = new HttpParams();
    if (warehouseId) params = params.set('warehouseId', warehouseId);
    return this.http.get<StockOverview>(`${this.apiUrl}/overview`, { params });
  }

  getStockList(query: Record<string, string | number | boolean | undefined | null>): Observable<PaginatedResult<SkuStockRow>> {
    return this.http.get<PaginatedResult<SkuStockRow>>(`${this.apiUrl}/stock`, {
      params: this.toParams(query),
    });
  }

  getSkuDetail(variantId: string, warehouseId?: string): Observable<{
    variantId: string;
    productId: string;
    productName: string;
    variantName: string;
    sku: string;
    barcode?: string | null;
    category: { id: string; name: string };
    batchTrackingEnabled: boolean;
    expiryDateTracking: boolean;
    onHandStock: number;
    reservedStock: number;
    availableStock: number;
    damagedStock: number;
    expiredStock: number;
    reorderLevel: number;
    unitCost: number;
    warehouseBalances: unknown[];
    batches: StockBatchRecord[];
    recentMovements: StockMovementRecord[];
  }> {
    let params = new HttpParams();
    if (warehouseId) params = params.set('warehouseId', warehouseId);
    return this.http.get<any>(`${this.apiUrl}/sku/${variantId}`, { params });
  }

  // Stock Entries
  listStockEntries(query: Record<string, string | number | undefined>): Observable<PaginatedResult<StockEntryRecord>> {
    return this.http.get<PaginatedResult<StockEntryRecord>>(`${this.apiUrl}/stock-entries`, {
      params: this.toParams(query),
    });
  }

  getStockEntry(id: string): Observable<StockEntryRecord> {
    return this.http.get<StockEntryRecord>(`${this.apiUrl}/stock-entries/${id}`);
  }

  createStockEntry(payload: object): Observable<StockEntryRecord> {
    return this.http.post<StockEntryRecord>(`${this.apiUrl}/stock-entries`, payload);
  }

  updateStockEntry(id: string, payload: object): Observable<StockEntryRecord> {
    return this.http.put<StockEntryRecord>(`${this.apiUrl}/stock-entries/${id}`, payload);
  }

  postStockEntry(id: string): Observable<StockEntryRecord> {
    return this.http.post<StockEntryRecord>(`${this.apiUrl}/stock-entries/${id}/post`, {});
  }

  reverseStockEntry(id: string, reason: string): Observable<StockEntryRecord> {
    return this.http.post<StockEntryRecord>(`${this.apiUrl}/stock-entries/${id}/reverse`, { reason });
  }

  // Single SKU Adjustment
  adjustSingleSku(payload: object): Observable<StockEntryRecord> {
    return this.http.post<StockEntryRecord>(`${this.apiUrl}/adjust`, payload);
  }

  // Movements
  getMovements(query: Record<string, string | number | undefined>): Observable<PaginatedResult<StockMovementRecord>> {
    return this.http.get<PaginatedResult<StockMovementRecord>>(`${this.apiUrl}/movements`, {
      params: this.toParams(query),
    });
  }

  // Physical Stock Counts
  listStockCounts(query: Record<string, string | number | undefined>): Observable<PaginatedResult<StockCountRecord>> {
    return this.http.get<PaginatedResult<StockCountRecord>>(`${this.apiUrl}/stock-counts`, {
      params: this.toParams(query),
    });
  }

  getStockCount(id: string): Observable<StockCountRecord> {
    return this.http.get<StockCountRecord>(`${this.apiUrl}/stock-counts/${id}`);
  }

  createStockCount(payload: object): Observable<StockCountRecord> {
    return this.http.post<StockCountRecord>(`${this.apiUrl}/stock-counts`, payload);
  }

  saveStockCountItems(id: string, payload: object): Observable<StockCountRecord> {
    return this.http.put<StockCountRecord>(`${this.apiUrl}/stock-counts/${id}/items`, payload);
  }

  approveStockCount(id: string, notes?: string): Observable<StockCountRecord> {
    return this.http.post<StockCountRecord>(`${this.apiUrl}/stock-counts/${id}/approve`, { notes });
  }

  // Import
  downloadImportTemplate(format: 'xlsx' | 'csv'): Observable<Blob> {
    return this.http.get(`${this.apiUrl}/import/template`, {
      params: { format },
      responseType: 'blob',
    });
  }

  previewImport(file: File, warehouseId?: string): Observable<StockImportPreviewResponse> {
    const formData = new FormData();
    formData.append('file', file);
    let params = new HttpParams();
    if (warehouseId) params = params.set('warehouseId', warehouseId);
    return this.http.post<StockImportPreviewResponse>(`${this.apiUrl}/import/preview`, formData, { params });
  }

  confirmImport(payload: object): Observable<{
    posted: boolean;
    importId: string;
    totalRecords: number;
    successRecords: number;
    failedRecords: number;
    stockEntries: { id: string; referenceNumber: string; entryType: string }[];
    message: string;
  }> {
    return this.http.post<any>(`${this.apiUrl}/import/confirm`, payload);
  }

  getImportHistory(page = 1, limit = 15): Observable<PaginatedResult<StockImportHistoryRow>> {
    return this.http.get<PaginatedResult<StockImportHistoryRow>>(`${this.apiUrl}/import/history`, {
      params: { page: String(page), limit: String(limit) },
    });
  }

  downloadImportErrorReport(importId: string): Observable<Blob> {
    return this.http.get(`${this.apiUrl}/import/${importId}/error-report`, {
      responseType: 'blob',
    });
  }

  // Batches
  listBatches(query: Record<string, string | number | undefined>): Observable<
    PaginatedResult<StockBatchRecord> & {
      alerts?: { expired: number; expiring30: number; expiring60: number; expiring90: number };
    }
  > {
    return this.http.get<any>(`${this.apiUrl}/batches`, {
      params: this.toParams(query),
    });
  }

  getBatch(id: string): Observable<StockBatchRecord> {
    return this.http.get<StockBatchRecord>(`${this.apiUrl}/batches/${id}`);
  }

  updateBatchStatus(id: string, status: StockBatchStatus, notes?: string): Observable<StockBatchRecord> {
    return this.http.patch<StockBatchRecord>(`${this.apiUrl}/batches/${id}/status`, { status, notes });
  }

  // Warehouses & Transfers
  listWarehouses(includeInactive = false): Observable<Warehouse[]> {
    return this.http.get<Warehouse[]>(`${this.apiUrl}/warehouses`, {
      params: { includeInactive: String(includeInactive) },
    });
  }

  createWarehouse(payload: object): Observable<Warehouse> {
    return this.http.post<Warehouse>(`${this.apiUrl}/warehouses`, payload);
  }

  updateWarehouse(id: string, payload: object): Observable<Warehouse> {
    return this.http.put<Warehouse>(`${this.apiUrl}/warehouses/${id}`, payload);
  }

  transferStock(payload: object): Observable<StockEntryRecord> {
    return this.http.post<StockEntryRecord>(`${this.apiUrl}/transfers`, payload);
  }

  // Reports
  getReport(reportType: StockReportType, query: Record<string, string | undefined>): Observable<StockReportResponse> {
    return this.http.get<StockReportResponse>(`${this.apiUrl}/reports/${reportType}`, {
      params: this.toParams(query),
    });
  }

  exportReport(
    reportType: StockReportType,
    format: 'csv' | 'excel',
    query: Record<string, string | undefined>,
  ): Observable<Blob> {
    const params = this.toParams({ ...query, format });
    return this.http.get(`${this.apiUrl}/reports/${reportType}/export`, {
      params,
      responseType: 'blob',
    });
  }

  private toParams(query: Record<string, unknown>): HttpParams {
    let params = new HttpParams();
    Object.entries(query).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') {
        params = params.set(key, String(value));
      }
    });
    return params;
  }
}
