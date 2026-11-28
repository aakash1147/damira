import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { MasterDataRecord } from '../models/system.model';

@Injectable({ providedIn: 'root' })
export class MasterDataService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/master-data`;

  getStates(): Observable<MasterDataRecord[]> {
    return this.http.get<MasterDataRecord[]>(`${this.apiUrl}/states`);
  }

  getCities(stateId?: string): Observable<MasterDataRecord[]> {
    const url = stateId
      ? `${this.apiUrl}/cities?stateId=${encodeURIComponent(stateId)}`
      : `${this.apiUrl}/cities`;
    return this.http.get<MasterDataRecord[]>(url);
  }

  getCountries(): Observable<MasterDataRecord[]> {
    return this.http.get<MasterDataRecord[]>(`${this.apiUrl}/countries`);
  }

  getCustomerTypes(): Observable<MasterDataRecord[]> {
    return this.http.get<MasterDataRecord[]>(`${this.apiUrl}/customer-types`);
  }

  getDepartments(): Observable<MasterDataRecord[]> {
    return this.http.get<MasterDataRecord[]>(`${this.apiUrl}/departments`);
  }

  getDesignations(): Observable<MasterDataRecord[]> {
    return this.http.get<MasterDataRecord[]>(`${this.apiUrl}/designations`);
  }

  getAddressTypes(): Observable<MasterDataRecord[]> {
    return this.http.get<MasterDataRecord[]>(`${this.apiUrl}/address-types`);
  }

  createState(payload: Record<string, unknown>): Observable<unknown> {
    return this.http.post(`${this.apiUrl}/states`, payload);
  }

  createCity(payload: Record<string, unknown>): Observable<unknown> {
    return this.http.post(`${this.apiUrl}/cities`, payload);
  }

  createOrganizationItem(
    type: 'departments' | 'designations' | 'customer-types' | 'address-types',
    payload: Record<string, unknown>,
  ): Observable<unknown> {
    return this.http.post(`${this.apiUrl}/${type}`, payload);
  }
}
