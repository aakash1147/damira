import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  OrderDashboardSummary,
  OrderListItem,
  OrderDetail,
  CreateOrderPayload,
  CustomerOrderHistoryResponse,
  OrderStatus,
  PaymentMethod,
} from '../models/orders.model';
import { PaginatedResponse } from '../models/api-response.model';

@Injectable({
  providedIn: 'root',
})
export class OrdersService {
  private http = inject(HttpClient);
  private readonly API_URL = `${environment.apiUrl}/orders`;

  getDashboardSummary(): Observable<OrderDashboardSummary> {
    return this.http.get<OrderDashboardSummary>(`${this.API_URL}/dashboard`);
  }

  findAll(params: {
    page?: number;
    limit?: number;
    search?: string;
    status?: string;
    paymentStatus?: string;
    orderType?: string;
    channelCode?: string;
    customerId?: string;
    stateId?: string;
    startDate?: string;
    endDate?: string;
    sortBy?: string;
    sortOrder?: 'asc' | 'desc';
  }): Observable<{ data: OrderListItem[]; pagination: { page: number; limit: number; total: number; totalPages: number } }> {
    let httpParams = new HttpParams();
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null && value !== '') {
        httpParams = httpParams.set(key, String(value));
      }
    }

    return this.http.get<{ data: OrderListItem[]; pagination: { page: number; limit: number; total: number; totalPages: number } }>(
      this.API_URL,
      { params: httpParams },
    );
  }

  findById(id: string): Observable<OrderDetail> {
    return this.http.get<OrderDetail>(`${this.API_URL}/${id}`);
  }

  create(payload: CreateOrderPayload): Observable<OrderDetail> {
    return this.http.post<OrderDetail>(this.API_URL, payload);
  }

  updateStatus(
    id: string,
    dto: {
      status: OrderStatus;
      reason?: string;
      courierName?: string;
      trackingNumber?: string;
      shippingMethod?: string;
      notes?: string;
    },
  ): Observable<OrderDetail> {
    return this.http.patch<OrderDetail>(`${this.API_URL}/${id}/status`, dto);
  }

  recordPayment(
    id: string,
    dto: {
      paymentMethod: PaymentMethod;
      amount: number;
      transactionRef?: string;
      gatewayFee?: number;
      isCod?: boolean;
      isRemitted?: boolean;
      notes?: string;
    },
  ): Observable<OrderDetail> {
    return this.http.post<OrderDetail>(`${this.API_URL}/${id}/payments`, dto);
  }

  createReturn(
    id: string,
    dto: {
      reason: string;
      refundAmount: number;
      notes?: string;
    },
  ): Observable<unknown> {
    return this.http.post(`${this.API_URL}/${id}/returns`, dto);
  }

  recordRefund(
    id: string,
    dto: {
      amount: number;
      refundMethod: PaymentMethod;
      refundRef?: string;
      reason: string;
      notes?: string;
    },
  ): Observable<OrderDetail> {
    return this.http.post<OrderDetail>(`${this.API_URL}/${id}/refunds`, dto);
  }

  generateInvoice(id: string, notes?: string): Observable<unknown> {
    return this.http.post(`${this.API_URL}/${id}/invoice`, { notes });
  }

  getInvoice(id: string): Observable<unknown> {
    return this.http.get(`${this.API_URL}/${id}/invoice`);
  }

  getCustomerOrderHistory(customerId: string): Observable<CustomerOrderHistoryResponse> {
    return this.http.get<CustomerOrderHistoryResponse>(`${this.API_URL}/customer/${customerId}/history`);
  }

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
