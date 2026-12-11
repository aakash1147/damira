import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  CustomerImportHistoryRecord,
  CustomerImportPreview,
  CustomerImportPreviewRow,
  CustomerImportSummary,
} from '../models/system.model';

@Injectable({ providedIn: 'root' })
export class CustomerImportService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/customer-import`;

  getHistory(): Observable<{ data: CustomerImportHistoryRecord[] }> {
    return this.http.get<{ data: CustomerImportHistoryRecord[] }>(`${this.apiUrl}/history`);
  }

  downloadTemplate(format: 'xlsx' | 'csv'): Observable<Blob> {
    return this.http.get(`${this.apiUrl}/template?format=${format}`, {
      responseType: 'blob',
    });
  }

  preview(file: File): Observable<CustomerImportPreview> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<CustomerImportPreview>(`${this.apiUrl}/preview`, formData);
  }

  confirm(payload: {
    rows: CustomerImportPreviewRow[];
    duplicateStrategy: 'SKIP' | 'UPDATE' | 'IMPORT_NEW';
    fileName: string;
    fileSize: number;
  }): Observable<CustomerImportSummary> {
    return this.http.post<CustomerImportSummary>(`${this.apiUrl}/confirm`, payload);
  }

  downloadErrorReport(importId: string): Observable<Blob> {
    return this.http.get(`${this.apiUrl}/${importId}/error-report`, {
      responseType: 'blob',
    });
  }
}
