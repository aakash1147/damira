import { HttpErrorResponse } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { AuthService } from '../../../core/services/auth.service';
import { HasPermissionDirective } from '../../../core/directives/has-permission.directive';
import {
  DashboardBusinessSummary,
  DashboardCustomerSummary,
  DashboardEmployeeActivity,
  DashboardEmployeeSummary,
  DashboardExpenseSummary,
  DashboardOrderSummary,
  DashboardProductSummary,
  DashboardProductPerformance,
  DashboardRecentActivity,
  DashboardPaymentSummary,
  DashboardBusinessAlert,
  DashboardCustomerRetention,
  DashboardTargetSummary,
  DashboardPreference,
  DashboardSalesGrowth,
  DashboardHealthStatus,
} from '../../../core/models/dashboard.model';
import { DashboardService } from '../../../core/services/dashboard.service';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, MatButtonModule, MatIconModule, HasPermissionDirective],
  templateUrl: './dashboard.component.html',
  styleUrl: './dashboard.component.scss',
})
export class DashboardComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly dashboardService = inject(DashboardService);
  currentUser = this.authService.currentUser;

  selectedPreset = 'THIS_MONTH';
  customStart = '';
  customEnd = '';
  startDate = '';
  endDate = '';

  executive = signal<DashboardBusinessSummary | null>(null);
  customers = signal<DashboardCustomerSummary | null>(null);
  orders = signal<DashboardOrderSummary | null>(null);
  expenses = signal<DashboardExpenseSummary | null>(null);
  products = signal<DashboardProductSummary | null>(null);
  employees = signal<DashboardEmployeeSummary | null>(null);
  employeeActivities = signal<DashboardEmployeeActivity[]>([]);
  activities = signal<DashboardRecentActivity[]>([]);
  payments = signal<DashboardPaymentSummary | null>(null);
  alerts = signal<DashboardBusinessAlert[]>([]);
  retention = signal<DashboardCustomerRetention | null>(null);
  targets = signal<DashboardTargetSummary | null>(null);
  preference = signal<DashboardPreference | null>(null);
  salesGrowth = signal<DashboardSalesGrowth | null>(null);
  businessHealth = signal<DashboardHealthStatus[]>([]);
  growthGranularity = 'MONTHLY';
  productMetric: 'revenue' | 'units' = 'units';

  executiveLoading = signal(false);
  customersLoading = signal(false);
  ordersLoading = signal(false);
  expensesLoading = signal(false);
  productsLoading = signal(false);
  employeesLoading = signal(false);
  activitiesLoading = signal(false);
  paymentsLoading = signal(false);
  alertsLoading = signal(false);
  retentionLoading = signal(false);
  targetsLoading = signal(false);
  growthLoading = signal(false);
  healthLoading = signal(false);

  executiveError = signal('');
  customersError = signal('');
  ordersError = signal('');
  expensesError = signal('');
  productsError = signal('');
  employeesError = signal('');
  activitiesError = signal('');
  paymentsError = signal('');
  alertsError = signal('');
  retentionError = signal('');
  targetsError = signal('');
  growthError = signal('');
  healthError = signal('');

  targetForm = { year: new Date().getFullYear(), month: new Date().getMonth() + 1, revenueTarget: 0, ordersTarget: 0, newCustomersTarget: 0 };
  hiddenSections = signal<string[]>([]);
  private preferenceApplied = false;

  ngOnInit(): void {
    this.applyPreset('THIS_MONTH');
  }

  applyPreset(preset: string): void {
    this.selectedPreset = preset;
    const now = new Date();
    const toDate = (date: Date) => date.toISOString().slice(0, 10);
    let start: Date;
    let end = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (preset === 'TODAY') start = new Date(end);
    else if (preset === 'YESTERDAY') {
      start = new Date(end);
      start.setDate(start.getDate() - 1);
      end = new Date(start);
    } else if (preset === 'LAST_7') {
      start = new Date(end);
      start.setDate(start.getDate() - 6);
    } else if (preset === 'LAST_30') {
      start = new Date(end);
      start.setDate(start.getDate() - 29);
    } else if (preset === 'THIS_MONTH') {
      start = new Date(now.getFullYear(), now.getMonth(), 1);
    } else if (preset === 'LAST_MONTH') {
      start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      end = new Date(now.getFullYear(), now.getMonth(), 0);
    } else if (preset === 'THIS_YEAR') {
      start = new Date(now.getFullYear(), 0, 1);
    } else if (preset === 'LAST_YEAR') {
      start = new Date(now.getFullYear() - 1, 0, 1);
      end = new Date(now.getFullYear() - 1, 11, 31);
    } else {
      if (!this.customStart || !this.customEnd) return;
      start = new Date(`${this.customStart}T00:00:00`);
      end = new Date(`${this.customEnd}T00:00:00`);
    }
    this.startDate = toDate(start);
    this.endDate = toDate(end);
    this.dashboardService.updatePreference({
      datePreset: preset,
      hiddenSections: this.hiddenSections(),
      sectionOrder: [],
    }).subscribe();
    this.loadData();
  }

  loadData(): void {
    this.loadExecutive();
    this.loadCustomers();
    this.loadOrders();
    this.loadExpenses();
    this.loadProducts();
    this.loadEmployees();
    this.loadActivities();
    this.loadPayments();
    this.loadAlerts();
    this.loadRetention();
    this.loadTargets();
    this.loadPreference();
    this.loadSalesGrowth();
    this.loadBusinessHealth();
  }

  private loadExecutive(): void {
    this.executiveLoading.set(true);
    this.executiveError.set('');
    this.dashboardService.getExecutiveSummary(this.startDate, this.endDate).subscribe({
      next: (summary) => { this.executive.set(summary as DashboardBusinessSummary); this.executiveLoading.set(false); },
      error: (error) => { this.executiveError.set(this.errorMessage(error, 'business KPIs')); this.executiveLoading.set(false); },
    });
  }

  private loadCustomers(): void {
    this.customersLoading.set(true);
    this.customersError.set('');
    this.dashboardService.getCustomerSummary(this.startDate, this.endDate).subscribe({
      next: (summary) => { this.customers.set(summary); this.customersLoading.set(false); },
      error: (error) => { this.customersError.set(this.errorMessage(error, 'customer overview')); this.customersLoading.set(false); },
    });
  }

  private loadOrders(): void {
    this.ordersLoading.set(true);
    this.ordersError.set('');
    this.dashboardService.getOrderSummary(this.startDate, this.endDate).subscribe({
      next: (summary) => { this.orders.set(summary); this.ordersLoading.set(false); },
      error: (error) => { this.ordersError.set(this.errorMessage(error, 'order overview')); this.ordersLoading.set(false); },
    });
  }

  private loadExpenses(): void {
    this.expensesLoading.set(true);
    this.expensesError.set('');
    this.dashboardService.getExpenseSummary(this.startDate, this.endDate).subscribe({
      next: (summary) => { this.expenses.set(summary); this.expensesLoading.set(false); },
      error: (error) => { this.expensesError.set(this.errorMessage(error, 'expense overview')); this.expensesLoading.set(false); },
    });
  }

  private loadProducts(): void {
    this.productsLoading.set(true);
    this.productsError.set('');
    this.dashboardService.getProductSummary(this.startDate, this.endDate).subscribe({
      next: (summary) => { this.products.set(summary); this.productsLoading.set(false); },
      error: (error) => { this.productsError.set(this.errorMessage(error, 'product performance')); this.productsLoading.set(false); },
    });
  }

  private loadEmployees(): void {
    this.employeesLoading.set(true);
    this.employeesError.set('');
    this.dashboardService.getEmployeeSummary().subscribe({
      next: (summary) => { this.employees.set(summary); this.employeesLoading.set(false); },
      error: (error) => { this.employeesError.set(this.errorMessage(error, 'employee overview')); this.employeesLoading.set(false); },
    });
  }

  private loadActivities(): void {
    this.activitiesLoading.set(true);
    this.activitiesError.set('');
    this.dashboardService.getRecentActivities().subscribe({
      next: (items) => { this.activities.set(items); this.activitiesLoading.set(false); },
      error: (error) => { this.activitiesError.set(this.errorMessage(error, 'recent activity')); this.activitiesLoading.set(false); },
    });
    this.dashboardService.getRecentEmployeeActivities().subscribe({
      next: (items) => this.employeeActivities.set(items),
      error: () => undefined,
    });
  }

  private loadPayments(): void {
    this.paymentsLoading.set(true);
    this.paymentsError.set('');
    this.dashboardService.getPaymentSummary(this.startDate, this.endDate).subscribe({
      next: (summary) => { this.payments.set(summary); this.paymentsLoading.set(false); },
      error: (error) => { this.paymentsError.set(this.errorMessage(error, 'payment collection')); this.paymentsLoading.set(false); },
    });
  }

  private loadAlerts(): void {
    this.alertsLoading.set(true);
    this.alertsError.set('');
    this.dashboardService.getBusinessAlerts(this.startDate, this.endDate).subscribe({
      next: (alerts) => { this.alerts.set(alerts); this.alertsLoading.set(false); },
      error: (error) => {
        this.alertsError.set(this.errorMessage(error, 'business alerts'));
        this.alertsLoading.set(false);
      },
    });
  }

  private loadRetention(): void {
    this.retentionLoading.set(true);
    this.retentionError.set('');
    this.dashboardService.getCustomerRetention(this.startDate, this.endDate).subscribe({
      next: (summary) => { this.retention.set(summary); this.retentionLoading.set(false); },
      error: (error) => { this.retentionError.set(this.errorMessage(error, 'customer retention')); this.retentionLoading.set(false); },
    });
  }

  private loadTargets(): void {
    this.targetsLoading.set(true);
    this.targetsError.set('');
    this.dashboardService.getTargets(new Date().getFullYear()).subscribe({
      next: (summary) => {
        this.targets.set(summary);
        if (summary.currentAchievement) {
          this.targetForm.revenueTarget = summary.currentAchievement.revenue.target;
          this.targetForm.ordersTarget = summary.currentAchievement.orders.target;
          this.targetForm.newCustomersTarget = summary.currentAchievement.newCustomers.target;
        }
        this.targetsLoading.set(false);
      },
      error: (error) => { this.targetsError.set(this.errorMessage(error, 'business targets')); this.targetsLoading.set(false); },
    });
  }

  saveTarget(): void {
    this.dashboardService.upsertTarget(this.targetForm).subscribe({
      next: () => this.loadTargets(),
      error: (error) => this.targetsError.set(this.errorMessage(error, 'business target')),
    });
  }

  private loadPreference(): void {
    this.dashboardService.getPreference().subscribe({
      next: (value) => {
        this.preference.set(value);
        this.hiddenSections.set(value?.hiddenSections || []);
        if (!this.preferenceApplied && value?.datePreset) {
          this.preferenceApplied = true;
          this.applyPreset(value.datePreset);
        }
      },
      error: () => undefined,
    });
  }

  private loadSalesGrowth(): void {
    this.growthLoading.set(true);
    this.growthError.set('');
    this.dashboardService.getSalesGrowth(this.startDate, this.endDate, this.growthGranularity).subscribe({
      next: (growth) => { this.salesGrowth.set(growth); this.growthLoading.set(false); },
      error: (error) => { this.growthError.set(this.errorMessage(error, 'sales growth')); this.growthLoading.set(false); },
    });
  }

  setGrowthGranularity(granularity: string): void {
    this.growthGranularity = granularity;
    this.loadSalesGrowth();
  }

  private loadBusinessHealth(): void {
    this.healthLoading.set(true);
    this.healthError.set('');
    this.dashboardService.getBusinessHealth(this.startDate, this.endDate).subscribe({
      next: (health) => { this.businessHealth.set(health); this.healthLoading.set(false); },
      error: (error) => { this.healthError.set(this.errorMessage(error, 'business health')); this.healthLoading.set(false); },
    });
  }

  downloadDashboard(format: 'excel' | 'pdf'): void {
    const request = format === 'excel'
      ? this.dashboardService.exportExcel(this.startDate, this.endDate)
      : this.dashboardService.exportPdf(this.startDate, this.endDate);
    request.subscribe({
      next: (blob) => {
        const extension = format === 'excel' ? 'xlsx' : 'pdf';
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `DAMIRA_Dashboard_${this.startDate}_${this.endDate}.${extension}`;
        link.click();
        URL.revokeObjectURL(url);
      },
      error: (error) => this.growthError.set(this.errorMessage(error, 'dashboard export')),
    });
  }

  toggleSection(section: string): void {
    const current = this.hiddenSections();
    const next = current.includes(section)
      ? current.filter((item) => item !== section)
      : [...current, section];
    this.hiddenSections.set(next);
    this.dashboardService.updatePreference({
      datePreset: this.selectedPreset,
      hiddenSections: next,
      sectionOrder: [],
    }).subscribe();
  }

  sectionVisible(section: string): boolean {
    return !this.hiddenSections().includes(section);
  }

  rupees(value: number): string {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value || 0);
  }

  change(change: number | null): string {
    if (change === null) return 'Comparison unavailable';
    const sign = change > 0 ? '+' : '';
    return `${sign}${change}%`;
  }

  changeClass(change: number | null): string {
    if (change === null) return '';
    return change >= 0 ? 'positive' : 'negative';
  }

  monthlyMax(): number {
    const series = this.executive()?.revenueAndExpenses || [];
    return Math.max(1, ...series.flatMap((item) => [item.revenue, item.expenses]));
  }

  barHeight(value: number): number {
    return Math.round((value / this.monthlyMax()) * 100);
  }

  growthBarHeight(value: number, series: { revenue: number }[]): number {
    const max = Math.max(1, ...series.map((item) => item.revenue));
    return Math.max(value > 0 ? 4 : 0, Math.round((value / max) * 100));
  }

  orderStatusTotal(summary: DashboardOrderSummary): number {
    return summary.pendingOrders + summary.processingOrders + summary.shippedOrders
      + summary.deliveredOrders + summary.cancelledOrders;
  }

  orderStatusPercent(count: number, summary: DashboardOrderSummary): number {
    const total = this.orderStatusTotal(summary);
    return total ? (count / total) * 100 : 0;
  }

  productRanking(summary: DashboardProductSummary): DashboardProductPerformance[] {
    return this.productMetric === 'revenue' ? summary.topByRevenue : summary.topByUnits;
  }

  productPerformancePercent(product: DashboardProductPerformance, summary: DashboardProductSummary): number {
    const ranking = this.productRanking(summary);
    const max = Math.max(0, ...ranking.map((item) => this.productMetric === 'revenue' ? item.revenue : item.units));
    const value = this.productMetric === 'revenue' ? product.revenue : product.units;
    return max ? (value / max) * 100 : 0;
  }

  private errorMessage(error: HttpErrorResponse, section: string): string {
    if (error.status === 403) return `Access denied: you cannot view ${section}.`;
    if (error.status === 401) return 'Your session has expired. Sign in again.';
    const message = error.error?.message;
    return Array.isArray(message) ? message.join(', ') : message || `Could not load ${section}.`;
  }
}
