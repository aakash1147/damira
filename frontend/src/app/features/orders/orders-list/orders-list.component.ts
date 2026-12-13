import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup } from '@angular/forms';
import { RouterModule, Router } from '@angular/router';
import { MatTableModule } from '@angular/material/table';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatChipsModule } from '@angular/material/chips';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatTooltipModule } from '@angular/material/tooltip';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatMenuModule } from '@angular/material/menu';

import { OrdersService } from '../../../core/services/orders.service';
import {
  OrderListItem,
  OrderDashboardSummary,
  OrderStatus,
  OrderType,
  PaymentStatus,
} from '../../../core/models/orders.model';
import { HasPermissionDirective } from '../../../core/directives/has-permission.directive';

@Component({
  selector: 'app-orders-list',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    RouterModule,
    MatTableModule,
    MatPaginatorModule,
    MatButtonModule,
    MatIconModule,
    MatChipsModule,
    MatInputModule,
    MatSelectModule,
    MatFormFieldModule,
    MatProgressBarModule,
    MatTooltipModule,
    MatSnackBarModule,
    MatMenuModule,
    HasPermissionDirective,
  ],
  templateUrl: './orders-list.component.html',
  styleUrl: './orders-list.component.scss',
})
export class OrdersListComponent implements OnInit {
  private readonly ordersService = inject(OrdersService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly snackBar = inject(MatSnackBar);

  displayedColumns: string[] = [
    'orderNumber',
    'orderDate',
    'customer',
    'items',
    'channel',
    'orderType',
    'netAmount',
    'paymentStatus',
    'status',
    'actions',
  ];

  dashboardSummary = signal<OrderDashboardSummary | null>(null);
  orders = signal<OrderListItem[]>([]);
  totalOrders = signal<number>(0);
  isLoading = signal<boolean>(false);
  isExporting = signal<boolean>(false);

  page = 1;
  pageSize = 20;

  filterForm: FormGroup = this.fb.group({
    search: [''],
    status: [''],
    paymentStatus: [''],
    orderType: [''],
    channelCode: [''],
    startDate: [''],
    endDate: [''],
  });

  statusList: OrderStatus[] = [
    'DRAFT',
    'PENDING_CONFIRMATION',
    'CONFIRMED',
    'PROCESSING',
    'PACKED',
    'DISPATCHED',
    'SHIPPED',
    'DELIVERED',
    'CANCELLED',
    'PARTIALLY_RETURNED',
    'RETURNED',
    'REFUNDED',
  ];

  channelList = [
    { code: 'WEBSITE', name: 'Own Website' },
    { code: 'AMAZON', name: 'Amazon India' },
    { code: 'FLIPKART', name: 'Flipkart' },
    { code: 'MEESHO', name: 'Meesho' },
    { code: 'WHATSAPP', name: 'WhatsApp Commerce' },
    { code: 'INSTAGRAM', name: 'Instagram Direct' },
    { code: 'BULK', name: 'Wholesale / Bulk Sales' },
    { code: 'OFFLINE', name: 'Offline / Retail' },
    { code: 'OTHER', name: 'Other Channels' },
  ];

  ngOnInit(): void {
    this.loadDashboard();
    this.loadOrders();
  }

  loadDashboard(): void {
    this.ordersService.getDashboardSummary().subscribe({
      next: (summary) => this.dashboardSummary.set(summary),
      error: () => this.snackBar.open('Could not load dashboard metrics', 'Dismiss', { duration: 3000 }),
    });
  }

  loadOrders(): void {
    this.isLoading.set(true);
    const filter = this.filterForm.value;

    this.ordersService
      .findAll({
        page: this.page,
        limit: this.pageSize,
        search: filter.search || undefined,
        status: filter.status || undefined,
        paymentStatus: filter.paymentStatus || undefined,
        orderType: filter.orderType || undefined,
        channelCode: filter.channelCode || undefined,
        startDate: filter.startDate || undefined,
        endDate: filter.endDate || undefined,
      })
      .subscribe({
        next: (res) => {
          this.orders.set(res.data);
          this.totalOrders.set(res.pagination.total);
          this.isLoading.set(false);
        },
        error: () => {
          this.isLoading.set(false);
          this.snackBar.open('Failed to load orders', 'Dismiss', { duration: 3000 });
        },
      });
  }

  onPageChange(event: PageEvent): void {
    this.page = event.pageIndex + 1;
    this.pageSize = event.pageSize;
    this.loadOrders();
  }

  applyFilters(): void {
    this.page = 1;
    this.loadOrders();
  }

  resetFilters(): void {
    this.filterForm.reset({
      search: '',
      status: '',
      paymentStatus: '',
      orderType: '',
      channelCode: '',
      startDate: '',
      endDate: '',
    });
    this.page = 1;
    this.loadOrders();
  }

  filterByQuickStatus(status: string): void {
    this.filterForm.patchValue({ status });
    this.applyFilters();
  }

  viewOrder(order: OrderListItem): void {
    this.router.navigate(['/orders', order.id]);
  }

  viewCustomer(customerId: string, event: Event): void {
    event.stopPropagation();
    this.router.navigate(['/crm/customers', customerId]);
  }

  exportExcel(): void {
    this.isExporting.set(true);
    this.snackBar.open('Exporting orders register to Excel...', 'OK', { duration: 2000 });
    this.ordersService.exportExcel(this.filterForm.value).subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `DAMIRA_Orders_Register_${Date.now()}.xlsx`;
        a.click();
        window.URL.revokeObjectURL(url);
        this.isExporting.set(false);
        this.snackBar.open('Excel downloaded successfully!', 'Dismiss', { duration: 3000 });
      },
      error: () => {
        this.isExporting.set(false);
        this.snackBar.open('Export failed', 'Dismiss', { duration: 3000 });
      },
    });
  }

  exportCsv(): void {
    this.isExporting.set(true);
    this.snackBar.open('Exporting orders register to CSV...', 'OK', { duration: 2000 });
    this.ordersService.exportCsv(this.filterForm.value).subscribe({
      next: (blob) => {
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `DAMIRA_Orders_Register_${Date.now()}.csv`;
        a.click();
        window.URL.revokeObjectURL(url);
        this.isExporting.set(false);
        this.snackBar.open('CSV downloaded successfully!', 'Dismiss', { duration: 3000 });
      },
      error: () => {
        this.isExporting.set(false);
        this.snackBar.open('Export failed', 'Dismiss', { duration: 3000 });
      },
    });
  }

  getStatusClass(status: OrderStatus): string {
    switch (status) {
      case 'DELIVERED':
        return 'status-delivered';
      case 'SHIPPED':
      case 'PACKED':
        return 'status-shipped';
      case 'PROCESSING':
      case 'CONFIRMED':
        return 'status-processing';
      case 'CANCELLED':
        return 'status-cancelled';
      case 'RETURNED':
      case 'REFUNDED':
        return 'status-returned';
      default:
        return 'status-pending';
    }
  }

  getPaymentStatusClass(status: PaymentStatus): string {
    switch (status) {
      case 'PAID':
        return 'payment-paid';
      case 'PARTIALLY_PAID':
        return 'payment-partial';
      case 'UNPAID':
        return 'payment-unpaid';
      case 'REFUNDED':
        return 'payment-refunded';
      default:
        return '';
    }
  }
}
