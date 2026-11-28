import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { RoleRecord } from '../models/system.model';

@Injectable({ providedIn: 'root' })
export class RolesService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/roles`;

  getRoles(): Observable<RoleRecord[]> {
    return this.http.get<RoleRecord[]>(this.apiUrl);
  }

  getRole(id: string): Observable<RoleRecord> {
    return this.http.get<RoleRecord>(`${this.apiUrl}/${id}`);
  }
}
