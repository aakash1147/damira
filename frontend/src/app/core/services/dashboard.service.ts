import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  DashboardCustomerSummary,
  DashboardEmployeeSummary,
  DashboardEmployeeActivity,
  DashboardExecutiveSummary,
} from '../models/dashboard.model';

@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/dashboard`;

  getExecutiveSummary(): Observable<DashboardExecutiveSummary> {
    return this.http.get<DashboardExecutiveSummary>(`${this.apiUrl}/executive`);
  }

  getCustomerSummary(): Observable<DashboardCustomerSummary> {
    return this.http.get<DashboardCustomerSummary>(`${this.apiUrl}/customers`);
  }

  getEmployeeSummary(): Observable<DashboardEmployeeSummary> {
    return this.http.get<DashboardEmployeeSummary>(`${this.apiUrl}/employees`);
  }

  getRecentEmployeeActivities(): Observable<DashboardEmployeeActivity[]> {
    return this.http.get<DashboardEmployeeActivity[]>(`${this.apiUrl}/employee-activities`);
  }
}
