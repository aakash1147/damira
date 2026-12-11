import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ResetPasswordResult, UserRecord } from '../models/system.model';

@Injectable({ providedIn: 'root' })
export class UsersService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/users`;

  getUsers(search = '', status = ''): Observable<{ data: UserRecord[] }> {
    let params = new HttpParams();
    if (search) params = params.set('search', search);
    if (status) params = params.set('status', status);
    return this.http.get<{ data: UserRecord[] }>(this.apiUrl, { params });
  }

  resetPassword(id: string): Observable<ResetPasswordResult> {
    return this.http.post<ResetPasswordResult>(`${this.apiUrl}/${id}/reset-password`, {});
  }

  setStatus(id: string, status: 'ACTIVE' | 'INACTIVE'): Observable<unknown> {
    return this.http.patch(`${this.apiUrl}/${id}/status`, { status });
  }
}
