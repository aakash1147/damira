import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  DashboardCustomerSummary,
  DashboardEmployeeSummary,
  DashboardEmployeeActivity,
  DashboardExecutiveSummary,
  DashboardBusinessSummary,
  DashboardOrderSummary,
  DashboardExpenseSummary,
  DashboardProductSummary,
  DashboardRecentActivity,
  DashboardPaymentSummary,
  DashboardBusinessAlert,
  DashboardCustomerRetention,
  DashboardTargetSummary,
  DashboardPreference,
  DashboardSalesGrowth,
  DashboardHealthStatus,
} from '../models/dashboard.model';

@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/dashboard`;

  getExecutiveSummary(startDate?: string, endDate?: string): Observable<DashboardExecutiveSummary | DashboardBusinessSummary> {
    return this.http.get<DashboardBusinessSummary>(`${this.apiUrl}/executive`, { params: this.dateParams(startDate, endDate) });
  }

  getCustomerSummary(startDate?: string, endDate?: string): Observable<DashboardCustomerSummary> {
    return this.http.get<DashboardCustomerSummary>(`${this.apiUrl}/customers`, { params: this.dateParams(startDate, endDate) });
  }

  getEmployeeSummary(): Observable<DashboardEmployeeSummary> {
    return this.http.get<DashboardEmployeeSummary>(`${this.apiUrl}/employees`);
  }

  getRecentEmployeeActivities(): Observable<DashboardEmployeeActivity[]> {
    return this.http.get<DashboardEmployeeActivity[]>(`${this.apiUrl}/employee-activities`);
  }

  getOrderSummary(startDate?: string, endDate?: string): Observable<DashboardOrderSummary> {
    return this.http.get<DashboardOrderSummary>(`${this.apiUrl}/orders`, { params: this.dateParams(startDate, endDate) });
  }

  getExpenseSummary(startDate?: string, endDate?: string): Observable<DashboardExpenseSummary> {
    return this.http.get<DashboardExpenseSummary>(`${this.apiUrl}/expenses`, { params: this.dateParams(startDate, endDate) });
  }

  getProductSummary(startDate?: string, endDate?: string): Observable<DashboardProductSummary> {
    return this.http.get<DashboardProductSummary>(`${this.apiUrl}/products`, { params: this.dateParams(startDate, endDate) });
  }

  getRecentActivities(): Observable<DashboardRecentActivity[]> {
    return this.http.get<DashboardRecentActivity[]>(`${this.apiUrl}/activities`);
  }

  getPaymentSummary(startDate?: string, endDate?: string): Observable<DashboardPaymentSummary> {
    return this.http.get<DashboardPaymentSummary>(`${this.apiUrl}/payments`, { params: this.dateParams(startDate, endDate) });
  }

  getBusinessAlerts(startDate?: string, endDate?: string): Observable<DashboardBusinessAlert[]> {
    return this.http.get<DashboardBusinessAlert[]>(`${this.apiUrl}/alerts`, { params: this.dateParams(startDate, endDate) });
  }

  getCustomerRetention(startDate?: string, endDate?: string): Observable<DashboardCustomerRetention> {
    return this.http.get<DashboardCustomerRetention>(`${this.apiUrl}/customer-retention`, { params: this.dateParams(startDate, endDate) });
  }

  getTargets(year?: number): Observable<DashboardTargetSummary> {
    let params = new HttpParams();
    if (year) params = params.set('year', String(year));
    return this.http.get<DashboardTargetSummary>(`${this.apiUrl}/targets`, { params });
  }

  upsertTarget(payload: { year: number; month: number; revenueTarget: number; ordersTarget: number; newCustomersTarget: number }): Observable<any> {
    return this.http.post(`${this.apiUrl}/targets`, payload);
  }

  getPreference(): Observable<DashboardPreference | null> {
    return this.http.get<DashboardPreference | null>(`${this.apiUrl}/preferences`);
  }

  updatePreference(payload: Partial<DashboardPreference>): Observable<DashboardPreference> {
    return this.http.put<DashboardPreference>(`${this.apiUrl}/preferences`, payload);
  }

  getSalesGrowth(startDate?: string, endDate?: string, granularity = 'MONTHLY'): Observable<DashboardSalesGrowth> {
    let params = this.dateParams(startDate, endDate);
    params = params.set('granularity', granularity);
    return this.http.get<DashboardSalesGrowth>(`${this.apiUrl}/sales-growth`, { params });
  }

  getBusinessHealth(startDate?: string, endDate?: string): Observable<DashboardHealthStatus[]> {
    return this.http.get<DashboardHealthStatus[]>(`${this.apiUrl}/business-health`, { params: this.dateParams(startDate, endDate) });
  }

  exportExcel(startDate?: string, endDate?: string): Observable<Blob> {
    return this.http.get(`${this.apiUrl}/export/excel`, { params: this.dateParams(startDate, endDate), responseType: 'blob' });
  }

  exportPdf(startDate?: string, endDate?: string): Observable<Blob> {
    return this.http.get(`${this.apiUrl}/export/pdf`, { params: this.dateParams(startDate, endDate), responseType: 'blob' });
  }

  private dateParams(startDate?: string, endDate?: string): HttpParams {
    let params = new HttpParams();
    if (startDate) params = params.set('startDate', startDate);
    if (endDate) params = params.set('endDate', endDate);
    return params;
  }
}
