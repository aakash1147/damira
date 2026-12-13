import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface ParsedOrderImportRow {
  rowNumber: number;
  externalOrderId?: string;
  orderDate?: string;
  channelCode: string;
  orderType: string;
  customerIdentifier: string;
  customerName?: string;
  customerEmail?: string;
  sku: string;
  quantity: number;
  unitPrice?: number;
  lineDiscount: number;
  orderDiscount: number;
  shippingCost: number;
  paymentMethod: string;
  advancePaid: number;
  orderStatus: string;
  resolvedCustomerLabel?: string;
  resolvedProductName?: string;
  groupKey: string;
  isValid: boolean;
  errors: string[];
}

export interface GroupedOrderPreview {
  groupKey: string;
  externalOrderId?: string;
  channelCode: string;
  customerLabel: string;
  itemCount: number;
  totalUnits: number;
  estimatedTotal: number;
  isValid: boolean;
  errors: string[];
}

export interface OrderImportPreviewResponse {
  rows: ParsedOrderImportRow[];
  groupedOrders: GroupedOrderPreview[];
  totalRows: number;
  totalOrders: number;
  validCount: number;
  errorCount: number;
}

export interface OrderImportResult {
  importId: string;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'PARTIALLY_FAILED' | 'FAILED';
  totalRecords: number;
  successRecords: number;
  failedRecords: number;
  createdOrdersCount: number;
}

export interface OrderImportHistoryRecord {
  id: string;
  fileName: string;
  fileFormat: string;
  status: string;
  totalRecords: number;
  successRecords: number;
  failedRecords: number;
  createdAt: string;
  uploadedBy?: {
    username: string;
    employee?: { firstName: string; lastName: string };
  };
}

@Injectable({ providedIn: 'root' })
export class OrderImportService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/order-import`;

  downloadTemplate(format: 'xlsx' | 'csv'): Observable<Blob> {
    return this.http.get(`${this.apiUrl}/template?format=${format}`, {
      responseType: 'blob',
    });
  }

  preview(file: File): Observable<OrderImportPreviewResponse> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<OrderImportPreviewResponse>(`${this.apiUrl}/preview`, formData);
  }

  confirm(payload: {
    rows: ParsedOrderImportRow[];
    fileName: string;
    fileSize: number;
  }): Observable<OrderImportResult> {
    return this.http.post<OrderImportResult>(`${this.apiUrl}/confirm`, payload);
  }

  getHistory(page = 1, limit = 10): Observable<{ data: OrderImportHistoryRecord[] }> {
    return this.http.get<{ data: OrderImportHistoryRecord[] }>(
      `${this.apiUrl}/history?page=${page}&limit=${limit}`,
    );
  }

  downloadErrorReport(importId: string): Observable<Blob> {
    return this.http.get(`${this.apiUrl}/${importId}/error-report`, {
      responseType: 'blob',
    });
  }
}
