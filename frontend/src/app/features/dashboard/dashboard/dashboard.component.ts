import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../../core/services/auth.service';
import { HasPermissionDirective } from '../../../core/directives/has-permission.directive';
import {
  DashboardCustomerSummary,
  DashboardEmployeeActivity,
  DashboardEmployeeSummary,
  DashboardExecutiveSummary,
} from '../../../core/models/dashboard.model';
import { DashboardService } from '../../../core/services/dashboard.service';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    MatButtonModule,
    MatIconModule,
    HasPermissionDirective,
  ],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly dashboardService = inject(DashboardService);
  currentUser = this.authService.currentUser;

  executiveSummary = signal<DashboardExecutiveSummary | null>(null);
  customerSummary = signal<DashboardCustomerSummary | null>(null);
  employeeSummary = signal<DashboardEmployeeSummary | null>(null);
  employeeActivities = signal<DashboardEmployeeActivity[]>([]);

  executiveLoading = signal(true);
  customersLoading = signal(true);
  employeesLoading = signal(true);
  activitiesLoading = signal(true);

  executiveError = signal<string | null>(null);
  customersError = signal<string | null>(null);
  employeesError = signal<string | null>(null);
  activitiesError = signal<string | null>(null);

  ngOnInit(): void {
    this.loadData();
  }

  loadData(): void {
    this.executiveSummary.set(null);
    this.customerSummary.set(null);
    this.employeeSummary.set(null);
    this.employeeActivities.set([]);

    this.executiveLoading.set(true);
    this.customersLoading.set(true);
    this.employeesLoading.set(true);
    this.activitiesLoading.set(true);
    this.executiveError.set(null);
    this.customersError.set(null);
    this.employeesError.set(null);
    this.activitiesError.set(null);

    this.dashboardService.getExecutiveSummary().subscribe({
      next: (summary) => {
        this.executiveSummary.set(summary);
        this.executiveLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.executiveError.set(this.getErrorMessage(error, 'executive KPIs'));
        this.executiveLoading.set(false);
      },
    });

    this.dashboardService.getCustomerSummary().subscribe({
      next: (summary) => {
        this.customerSummary.set(summary);
        this.customersLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.customersError.set(this.getErrorMessage(error, 'customer statistics'));
        this.customersLoading.set(false);
      },
    });

    this.dashboardService.getEmployeeSummary().subscribe({
      next: (summary) => {
        this.employeeSummary.set(summary);
        this.employeesLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.employeesError.set(this.getErrorMessage(error, 'employee statistics'));
        this.employeesLoading.set(false);
      },
    });

    this.dashboardService.getRecentEmployeeActivities().subscribe({
      next: (activities) => {
        this.employeeActivities.set(activities);
        this.activitiesLoading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.activitiesError.set(this.getErrorMessage(error, 'employee activity'));
        this.activitiesLoading.set(false);
      },
    });
  }

  channelSharePct(revenue: number): number {
    const total = this.executiveSummary()?.channelPerformance.reduce((s, c) => s + c.revenue, 0) || 0;
    return total > 0 ? Math.round((revenue / total) * 1000) / 10 : 0;
  }

  monthlyRevenuePct(revenue: number): number {
    const series = this.executiveSummary()?.monthlySeries || [];
    const max = Math.max(0, ...series.map((s) => s.revenue));
    return max > 0 ? Math.round((revenue / max) * 100) : 0;
  }

  private getErrorMessage(error: HttpErrorResponse, section: string): string {
    if (error.status === 403) {
      return `Access denied: you do not have permission to view ${section}.`;
    }
    if (error.status === 401) {
      return 'Your session has expired. Sign in again to load this data.';
    }

    const message = error.error?.message;
    if (Array.isArray(message)) return message.join(', ');
    if (typeof message === 'string' && message.trim()) return message;
    return `Could not load ${section}. Please try again.`;
  }
}
