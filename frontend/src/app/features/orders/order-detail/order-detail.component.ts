import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule, ActivatedRoute, Router } from '@angular/router';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatCardModule } from '@angular/material/card';
import { MatChipsModule } from '@angular/material/chips';
import { MatDividerModule } from '@angular/material/divider';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';

import { OrdersService } from '../../../core/services/orders.service';
import { OrderDetail, OrderInvoice, OrderStatus, PaymentMethod } from '../../../core/models/orders.model';

@Component({
  selector: 'app-order-detail',
  standalone: true,
  imports: [
    CommonModule,
    RouterModule,
    FormsModule,
    ReactiveFormsModule,
    MatButtonModule,
    MatIconModule,
    MatCardModule,
    MatChipsModule,
    MatDividerModule,
    MatProgressBarModule,
    MatSnackBarModule,
    MatDialogModule,
    MatFormFieldModule,
    MatInputModule,
    MatSelectModule,
  ],
  templateUrl: './order-detail.component.html',
  styleUrl: './order-detail.component.scss',
})
export class OrderDetailComponent implements OnInit {
  private readonly ordersService = inject(OrdersService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly snackBar = inject(MatSnackBar);

  order = signal<OrderDetail | null>(null);
  isLoading = signal<boolean>(true);

  // Status transition modal
  isStatusModalOpen = signal<boolean>(false);
  statusForm!: FormGroup;

  // Payment recording modal
  isPaymentModalOpen = signal<boolean>(false);
  paymentForm!: FormGroup;

  // Refund recording modal
  isRefundModalOpen = signal<boolean>(false);
  refundForm!: FormGroup;

  availableTransitions: { label: string; status: OrderStatus; icon: string }[] = [];

  ngOnInit(): void {
    this.initForms();
    this.route.paramMap.subscribe((params) => {
      const id = params.get('id');
      if (id) {
        this.loadOrder(id);
      }
    });
  }

  initForms(): void {
    this.statusForm = this.fb.group({
      status: ['', Validators.required],
      courierName: [''],
      trackingNumber: [''],
      reason: [''],
      notes: [''],
    });

    this.paymentForm = this.fb.group({
      amount: [0, [Validators.required, Validators.min(0.01)]],
      paymentMethod: ['UPI', Validators.required],
      transactionRef: [''],
      isCod: [false],
      isRemitted: [false],
      notes: [''],
    });

    this.refundForm = this.fb.group({
      amount: [0, [Validators.required, Validators.min(0.01)]],
      refundMethod: ['BANK_TRANSFER', Validators.required],
      refundRef: [''],
      reason: ['', Validators.required],
      notes: [''],
    });
  }

  loadOrder(id: string): void {
    this.isLoading.set(true);
    this.ordersService.findById(id).subscribe({
      next: (order) => {
        this.order.set(order);
        this.computeAvailableTransitions(order.status);
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
        this.snackBar.open('Could not load order details', 'Dismiss', { duration: 3000 });
      },
    });
  }

  computeAvailableTransitions(currentStatus: OrderStatus): void {
    const transitions: { label: string; status: OrderStatus; icon: string }[] = [];

    switch (currentStatus) {
      case 'DRAFT':
      case 'PENDING_CONFIRMATION':
        transitions.push({ label: 'Confirm Order', status: 'CONFIRMED', icon: 'check_circle' });
        transitions.push({ label: 'Cancel Order', status: 'CANCELLED', icon: 'cancel' });
        break;
      case 'CONFIRMED':
      case 'NEW':
        transitions.push({ label: 'Start Processing', status: 'PROCESSING', icon: 'autorenew' });
        transitions.push({ label: 'Cancel Order', status: 'CANCELLED', icon: 'cancel' });
        break;
      case 'PROCESSING':
        transitions.push({ label: 'Mark as Packed', status: 'PACKED', icon: 'shopping_bag' });
        transitions.push({ label: 'Cancel Order', status: 'CANCELLED', icon: 'cancel' });
        break;
      case 'PACKED':
        transitions.push({ label: 'Mark Dispatched', status: 'DISPATCHED', icon: 'local_shipping' });
        transitions.push({ label: 'Mark Shipped', status: 'SHIPPED', icon: 'local_shipping' });
        transitions.push({ label: 'Cancel Order', status: 'CANCELLED', icon: 'cancel' });
        break;
      case 'DISPATCHED':
        transitions.push({ label: 'Mark Shipped', status: 'SHIPPED', icon: 'local_shipping' });
        transitions.push({ label: 'Mark Delivered', status: 'DELIVERED', icon: 'check_circle' });
        break;
      case 'SHIPPED':
        transitions.push({ label: 'Mark as Delivered', status: 'DELIVERED', icon: 'check_circle' });
        transitions.push({ label: 'Mark Return Requested', status: 'RETURN_REQUESTED', icon: 'assignment_return' });
        break;
      case 'DELIVERED':
        transitions.push({ label: 'Partially Returned', status: 'PARTIALLY_RETURNED', icon: 'assignment_return' });
        transitions.push({ label: 'Process Customer Return', status: 'RETURNED', icon: 'assignment_return' });
        break;
    }

    this.availableTransitions = transitions;
  }

  openStatusModal(status: OrderStatus): void {
    this.statusForm.reset({
      status,
      courierName: this.order()?.courierName || '',
      trackingNumber: this.order()?.trackingNumber || '',
      reason: '',
      notes: '',
    });
    this.isStatusModalOpen.set(true);
  }

  submitStatusUpdate(): void {
    const o = this.order();
    if (!o || this.statusForm.invalid) return;

    this.ordersService.updateStatus(o.id, this.statusForm.value).subscribe({
      next: (updated) => {
        this.order.set(updated);
        this.computeAvailableTransitions(updated.status);
        this.isStatusModalOpen.set(false);
        this.snackBar.open(`Order status updated to ${updated.status}`, 'OK', { duration: 3000 });
      },
      error: (err) => {
        this.snackBar.open(err.error?.message || 'Status transition failed', 'Dismiss', { duration: 3000 });
      },
    });
  }

  openPaymentModal(): void {
    const o = this.order();
    this.paymentForm.reset({
      amount: o?.balanceDue || 0,
      paymentMethod: o?.paymentMethod || 'UPI',
      transactionRef: '',
      isCod: false,
      isRemitted: false,
      notes: '',
    });
    this.isPaymentModalOpen.set(true);
  }

  submitPayment(): void {
    const o = this.order();
    if (!o || this.paymentForm.invalid) return;

    this.ordersService.recordPayment(o.id, this.paymentForm.value).subscribe({
      next: (updated) => {
        this.order.set(updated);
        this.isPaymentModalOpen.set(false);
        this.snackBar.open('Payment recorded successfully!', 'OK', { duration: 3000 });
      },
      error: (err) => {
        this.snackBar.open(err.error?.message || 'Payment recording failed', 'Dismiss', { duration: 3000 });
      },
    });
  }

  openRefundModal(): void {
    const o = this.order();
    this.refundForm.reset({
      amount: Math.max(0, (o?.amountPaid || 0) - (o?.refundAmount || 0)),
      refundMethod: 'BANK_TRANSFER',
      refundRef: '',
      reason: '',
      notes: '',
    });
    this.isRefundModalOpen.set(true);
  }

  submitRefund(): void {
    const o = this.order();
    if (!o || this.refundForm.invalid) return;

    this.ordersService.recordRefund(o.id, this.refundForm.value).subscribe({
      next: (updated) => {
        this.order.set(updated);
        this.isRefundModalOpen.set(false);
        this.snackBar.open('Refund recorded separately from payment ledger.', 'OK', { duration: 3000 });
      },
      error: (err) => {
        this.snackBar.open(err.error?.message || 'Refund recording failed', 'Dismiss', { duration: 3000 });
      },
    });
  }

  generateInvoice(): void {
    const o = this.order();
    if (!o) return;
    this.ordersService.generateInvoice(o.id).subscribe({
      next: (invoice) => {
        this.order.set({ ...o, invoice: invoice as OrderInvoice });
        this.snackBar.open('Commercial invoice generated & locked!', 'OK', { duration: 3000 });
      },
      error: (err) => {
        this.snackBar.open(err.error?.message || 'Failed to generate invoice', 'Dismiss', { duration: 3000 });
      },
    });
  }

  printPackingSlip(): void {
    window.print();
  }
}
