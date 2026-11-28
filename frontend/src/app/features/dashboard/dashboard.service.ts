import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  DashboardCustomerSummary,
  DashboardEmployeeSummary,
  DashboardEmployeeActivity,
} from '../../core/models/dashboard.model';

@Injectable({ providedIn: 'root' })
export class DashboardService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/dashboard`;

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
