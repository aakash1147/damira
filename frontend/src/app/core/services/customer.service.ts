import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { CustomerListItem, CustomerProfile, CustomerAddress } from '../models/customer.model';
import { PaginatedResponse } from '../models/api-response.model';

@Injectable({
  providedIn: 'root',
})
export class CustomerService {
  private http = inject(HttpClient);
  private readonly API_URL = `${environment.apiUrl}/customers`;

  findAll(params: {
    page?: number;
    limit?: number;
    search?: string;
    customerTypeId?: string;
    status?: string;
    stateId?: string;
    cityId?: string;
    fromDate?: string;
    toDate?: string;
  }): Observable<PaginatedResponse<CustomerListItem>> {
    let httpParams = new HttpParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && value !== '') {
        httpParams = httpParams.set(key, String(value));
      }
    }

    return this.http.get<PaginatedResponse<CustomerListItem>>(this.API_URL, {
      params: httpParams,
    });
  }

  findById(id: string): Observable<CustomerProfile> {
    return this.http.get<CustomerProfile>(`${this.API_URL}/${id}`);
  }

  create(dto: object): Observable<CustomerProfile> {
    return this.http.post<CustomerProfile>(this.API_URL, dto);
  }

  update(id: string, dto: object): Observable<CustomerProfile> {
    return this.http.put<CustomerProfile>(`${this.API_URL}/${id}`, dto);
  }

  softDelete(id: string): Observable<unknown> {
    return this.http.delete(`${this.API_URL}/${id}`);
  }

  // Address Sub-Resource
  addAddress(customerId: string, dto: object): Observable<CustomerAddress> {
    return this.http.post<CustomerAddress>(`${this.API_URL}/${customerId}/addresses`, dto);
  }

  updateAddress(customerId: string, addressId: string, dto: object): Observable<CustomerAddress> {
    return this.http.put<CustomerAddress>(
      `${this.API_URL}/${customerId}/addresses/${addressId}`,
      dto,
    );
  }

  setDefaultBilling(customerId: string, addressId: string): Observable<unknown> {
    return this.http.patch(
      `${this.API_URL}/${customerId}/addresses/${addressId}/default-billing`,
      {},
    );
  }

  setDefaultShipping(customerId: string, addressId: string): Observable<unknown> {
    return this.http.patch(
      `${this.API_URL}/${customerId}/addresses/${addressId}/default-shipping`,
      {},
    );
  }

  deleteAddress(customerId: string, addressId: string): Observable<unknown> {
    return this.http.delete(`${this.API_URL}/${customerId}/addresses/${addressId}`);
  }

  // Export
  exportExcel(params: Record<string, string | number | boolean | null | undefined>): Observable<Blob> {
    let httpParams = new HttpParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && value !== '') {
        httpParams = httpParams.set(key, String(value));
      }
    }
    return this.http.get(`${this.API_URL}/export/excel`, {
      params: httpParams,
      responseType: 'blob',
    });
  }

  exportCsv(params: Record<string, string | number | boolean | null | undefined>): Observable<Blob> {
    let httpParams = new HttpParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && value !== '') {
        httpParams = httpParams.set(key, String(value));
      }
    }
    return this.http.get(`${this.API_URL}/export/csv`, {
      params: httpParams,
      responseType: 'blob',
    });
  }
}
