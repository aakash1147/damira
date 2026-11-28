import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuditLogRecord } from '../models/system.model';

@Injectable({ providedIn: 'root' })
export class AuditLogsService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/audit-logs`;

  getLogs(moduleFilter = '', actionFilter = ''): Observable<{ data: AuditLogRecord[] }> {
    let params = new HttpParams();
    if (moduleFilter) params = params.set('module', moduleFilter);
    if (actionFilter) params = params.set('action', actionFilter);
    return this.http.get<{ data: AuditLogRecord[] }>(this.apiUrl, { params });
  }
}
