import { CommonModule, DatePipe, DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { HasPermissionDirective } from '../../../core/directives/has-permission.directive';
import { InfluencerCategory, InfluencerDetail, InfluencerPage, InfluencerPayment } from '../../../core/models/influencer.model';
import { ExpensesService } from '../../../core/services/expenses.service';
import { InfluencersService } from '../../../core/services/influencers.service';
import { influencerCategoryLabel, influencerPurposeLabel, paymentMethodLabel } from '../influencer-options';

@Component({
  selector: 'app-influencer-detail',
  standalone: true,
  imports: [CommonModule, DatePipe, DecimalPipe, RouterModule, MatButtonModule, MatIconModule, HasPermissionDirective],
  templateUrl: './influencer-detail.component.html',
  styleUrl: './influencer-detail.component.scss',
})
export class InfluencerDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly service = inject(InfluencersService);
  private readonly expenses = inject(ExpensesService);

  readonly influencer = signal<InfluencerDetail | null>(null);
  readonly payments = signal<InfluencerPayment[]>([]);
  readonly loading = signal(true);
  readonly paymentsLoading = signal(false);
  readonly working = signal(false);
  readonly error = signal('');
  readonly pageData = signal<InfluencerPage<InfluencerPayment>['meta'] | null>(null);
  readonly pageSize = 10;
  private influencerId = '';
  page = 1;

  ngOnInit(): void {
    this.influencerId = this.route.snapshot.paramMap.get('id') || '';
    this.loadProfile();
    this.loadPayments();
  }

  loadProfile(): void {
    this.loading.set(true);
    this.service.getInfluencer(this.influencerId).subscribe({
      next: (value) => { this.influencer.set(value); this.loading.set(false); },
      error: (error: HttpErrorResponse) => { this.error.set(this.errorMessage(error)); this.loading.set(false); },
    });
  }

  loadPayments(): void {
    this.paymentsLoading.set(true);
    this.service.getInfluencerPayments(this.influencerId, { page: this.page, limit: this.pageSize }).subscribe({
      next: (result) => {
        this.payments.set(result.data);
        this.pageData.set(result.meta);
        this.paymentsLoading.set(false);
      },
      error: (error: HttpErrorResponse) => { this.error.set(this.errorMessage(error)); this.paymentsLoading.set(false); },
    });
  }

  toggleStatus(): void {
    const influencer = this.influencer();
    if (!influencer) return;
    const status = influencer.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    if (status === 'INACTIVE' && !window.confirm(`Deactivate ${influencer.name}?`)) return;
    this.working.set(true);
    this.service.setInfluencerStatus(influencer.id, status).subscribe({
      next: () => { this.working.set(false); this.loadProfile(); },
      error: (error: HttpErrorResponse) => { this.working.set(false); this.error.set(this.errorMessage(error)); },
    });
  }

  categoryLabel(category: InfluencerCategory): string {
    return influencerCategoryLabel(category);
  }

  purposeLabel = influencerPurposeLabel;
  methodLabel = paymentMethodLabel;

  rupees(value: number): string {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(value || 0);
  }

  viewReceipt(payment: InfluencerPayment): void {
    this.expenses.getAttachment(payment.expense.id).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank', 'noopener');
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      error: (error: HttpErrorResponse) => this.error.set(this.errorMessage(error)),
    });
  }

  private errorMessage(error: HttpErrorResponse): string {
    if (error.status === 403) return 'You do not have permission to view this influencer information.';
    const message = error.error?.message;
    return Array.isArray(message) ? message.join(', ') : message || 'Could not load influencer details.';
  }
}
