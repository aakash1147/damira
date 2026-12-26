import { CommonModule, DatePipe, DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { HasPermissionDirective } from '../../../core/directives/has-permission.directive';
import { InfluencerPayment, InfluencerPaymentPurpose } from '../../../core/models/influencer.model';
import { InfluencersService } from '../../../core/services/influencers.service';
import { influencerPurposeLabel, paymentMethodLabel, INFLUENCER_PAYMENT_PURPOSES } from '../influencer-options';

@Component({
  selector: 'app-influencer-payments',
  standalone: true,
  imports: [CommonModule, DatePipe, DecimalPipe, FormsModule, RouterModule, MatButtonModule, MatIconModule, HasPermissionDirective],
  templateUrl: './influencer-payments.component.html',
  styleUrl: './influencer-payments.component.scss',
})
export class InfluencerPaymentsComponent implements OnInit {
  private readonly service = inject(InfluencersService);

  readonly payments = signal<InfluencerPayment[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly pageData = signal<{ total: number; page: number; totalPages: number; hasNextPage: boolean; hasPreviousPage: boolean } | null>(null);
  readonly purposes = INFLUENCER_PAYMENT_PURPOSES;
  page = 1;
  readonly pageSize = 15;
  search = '';
  from = '';
  to = '';
  purpose = '';

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.service.getPayments({
      page: this.page,
      limit: this.pageSize,
      search: this.search.trim() || undefined,
      from: this.from || undefined,
      to: this.to || undefined,
      purpose: this.purpose || undefined,
    }).subscribe({
      next: (result) => {
        this.payments.set(result.data);
        this.pageData.set(result.meta);
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => { this.error.set(this.errorMessage(error)); this.loading.set(false); },
    });
  }

  applyFilters(): void {
    this.page = 1;
    this.load();
  }

  clearFilters(): void {
    this.search = '';
    this.from = '';
    this.to = '';
    this.purpose = '';
    this.applyFilters();
  }

  purposeLabel = influencerPurposeLabel;
  methodLabel = paymentMethodLabel;

  rupees(value: number): string {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(value || 0);
  }

  private errorMessage(error: HttpErrorResponse): string {
    if (error.status === 403) return 'You do not have permission to view influencer payments.';
    const message = error.error?.message;
    return Array.isArray(message) ? message.join(', ') : message || 'Could not load influencer payments.';
  }
}
