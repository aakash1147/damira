import { CommonModule, DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { HasPermissionDirective } from '../../../core/directives/has-permission.directive';
import { ExpensesService } from '../../../core/services/expenses.service';
import { InfluencerPayment } from '../../../core/models/influencer.model';
import { InfluencersService } from '../../../core/services/influencers.service';
import { influencerPurposeLabel, paymentMethodLabel } from '../influencer-options';

@Component({
  selector: 'app-influencer-payment-detail',
  standalone: true,
  imports: [CommonModule, DatePipe, RouterModule, MatButtonModule, MatIconModule, HasPermissionDirective],
  templateUrl: './influencer-payment-detail.component.html',
  styleUrl: './influencer-payment-detail.component.scss',
})
export class InfluencerPaymentDetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly service = inject(InfluencersService);
  private readonly expenses = inject(ExpensesService);

  readonly payment = signal<InfluencerPayment | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly success = signal('');
  readonly purposeLabel = influencerPurposeLabel;
  readonly methodLabel = paymentMethodLabel;

  ngOnInit(): void {
    const saved = this.route.snapshot.queryParamMap.get('saved');
    if (saved === 'created') this.success.set('Payment and its confirmed expense were recorded successfully.');
    if (saved === 'updated') this.success.set('Payment and its linked expense were updated successfully.');
    const id = this.route.snapshot.paramMap.get('paymentId');
    if (!id) return;
    this.service.getPayment(id).subscribe({
      next: (value) => { this.payment.set(value); this.loading.set(false); },
      error: (error: HttpErrorResponse) => { this.error.set(this.errorMessage(error)); this.loading.set(false); },
    });
  }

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
    if (error.status === 403) return 'You do not have permission to view this payment.';
    const message = error.error?.message;
    return Array.isArray(message) ? message.join(', ') : message || 'Could not load payment details.';
  }
}
