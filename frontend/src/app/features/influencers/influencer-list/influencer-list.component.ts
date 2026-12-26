import { CommonModule, DatePipe, DecimalPipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterModule } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { HasPermissionDirective } from '../../../core/directives/has-permission.directive';
import { InfluencerCategory, InfluencerListItem, InfluencerPage, InfluencerStatus } from '../../../core/models/influencer.model';
import { InfluencersService } from '../../../core/services/influencers.service';
import { INFLUENCER_CATEGORIES, influencerCategoryLabel } from '../influencer-options';

@Component({
  selector: 'app-influencer-list',
  standalone: true,
  imports: [CommonModule, DatePipe, DecimalPipe, FormsModule, RouterModule, MatButtonModule, MatIconModule, HasPermissionDirective],
  templateUrl: './influencer-list.component.html',
  styleUrl: './influencer-list.component.scss',
})
export class InfluencerListComponent implements OnInit {
  private readonly service = inject(InfluencersService);
  readonly categories = INFLUENCER_CATEGORIES;
  readonly influencers = signal<InfluencerListItem[]>([]);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly pageData = signal<InfluencerPage<InfluencerListItem>['meta'] | null>(null);
  readonly workingId = signal<string | null>(null);

  search = '';
  category = '';
  status = '';
  page = 1;
  readonly limit = 10;
  sortBy = 'createdAt';
  sortOrder: 'asc' | 'desc' = 'desc';

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set('');
    this.service.listInfluencers({
      page: this.page,
      limit: this.limit,
      search: this.search.trim(),
      category: this.category,
      status: this.status,
      sortBy: this.sortBy,
      sortOrder: this.sortOrder,
    }).subscribe({
      next: (result) => {
        this.influencers.set(result.data);
        this.pageData.set(result.meta);
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.error.set(this.errorMessage(error));
        this.loading.set(false);
      },
    });
  }

  applyFilters(): void {
    this.page = 1;
    this.load();
  }

  sort(field: string): void {
    if (this.sortBy === field) this.sortOrder = this.sortOrder === 'asc' ? 'desc' : 'asc';
    else {
      this.sortBy = field;
      this.sortOrder = 'asc';
    }
    this.load();
  }

  sortIndicator(field: string): string {
    if (field !== this.sortBy) return 'unfold_more';
    return this.sortOrder === 'asc' ? 'arrow_upward' : 'arrow_downward';
  }

  setStatus(influencer: InfluencerListItem): void {
    const status: InfluencerStatus = influencer.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    if (status === 'INACTIVE' && !window.confirm(`Deactivate ${influencer.name}?`)) return;
    this.workingId.set(influencer.id);
    this.service.setInfluencerStatus(influencer.id, status).subscribe({
      next: () => { this.workingId.set(null); this.load(); },
      error: (error: HttpErrorResponse) => {
        this.workingId.set(null);
        this.error.set(this.errorMessage(error));
      },
    });
  }

  categoryLabel(category: InfluencerCategory): string {
    return influencerCategoryLabel(category);
  }

  private errorMessage(error: HttpErrorResponse): string {
    if (error.status === 403) return 'You do not have permission for this influencer action.';
    const message = error.error?.message;
    return Array.isArray(message) ? message.join(', ') : message || 'Could not load influencers.';
  }
}
