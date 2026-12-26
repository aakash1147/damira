import { CommonModule, DatePipe, DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { RouterModule } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { HasPermissionDirective } from '../../../core/directives/has-permission.directive';
import { InfluencerOverview } from '../../../core/models/influencer.model';
import { InfluencersService } from '../../../core/services/influencers.service';
import { paymentMethodLabel, influencerPurposeLabel } from '../influencer-options';

@Component({
  selector: 'app-influencer-overview',
  standalone: true,
  imports: [CommonModule, DatePipe, DecimalPipe, RouterModule, MatButtonModule, MatIconModule, HasPermissionDirective],
  templateUrl: './influencer-overview.component.html',
  styleUrl: './influencer-overview.component.scss',
})
export class InfluencerOverviewComponent implements OnInit {
  private readonly service = inject(InfluencersService);
  overview = signal<InfluencerOverview | null>(null);
  loading = signal(false);
  error = signal('');
  readonly now = new Date();

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.service.getOverview().subscribe({
      next: (data) => { this.overview.set(data); this.loading.set(false); },
      error: (error: HttpErrorResponse) => { this.error.set(this.errorMessage(error)); this.loading.set(false); },
    });
  }

  rupees(value: number): string {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(value || 0);
  }

  barHeight(total: number, items: { total: number }[]): number {
    const maximum = Math.max(0, ...items.map((item) => item.total));
    return maximum ? Math.max(total > 0 ? 4 : 0, (total / maximum) * 100) : 0;
  }

  monthLabel(month: number): string {
    return new Date(2000, month - 1, 1).toLocaleDateString('en-IN', { month: 'short' });
  }

  purposeLabel = influencerPurposeLabel;
  methodLabel = paymentMethodLabel;

  private errorMessage(error: HttpErrorResponse): string {
    if (error.status === 403) return 'You do not have permission to view influencer reports.';
    const message = error.error?.message;
    return Array.isArray(message) ? message.join(', ') : message || 'Could not load influencer overview.';
  }
}
