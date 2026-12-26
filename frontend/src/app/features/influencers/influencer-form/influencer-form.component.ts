import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import {
  Influencer,
  InfluencerCategory,
  InfluencerContactMethod,
  InfluencerFormValue,
} from '../../../core/models/influencer.model';
import { InfluencersService } from '../../../core/services/influencers.service';
import { INFLUENCER_CATEGORIES, INFLUENCER_CONTACT_METHODS } from '../influencer-options';

@Component({
  selector: 'app-influencer-form',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterModule, MatButtonModule, MatIconModule],
  templateUrl: './influencer-form.component.html',
  styleUrl: './influencer-form.component.scss',
})
export class InfluencerFormComponent implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly service = inject(InfluencersService);

  readonly categories = INFLUENCER_CATEGORIES;
  readonly contactMethods = INFLUENCER_CONTACT_METHODS;
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly displayInfluencerId = signal('');
  influencerId: string | null = null;

  readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(150)]],
    instagramUsername: ['', Validators.maxLength(100)],
    instagramProfileUrl: ['', [Validators.maxLength(500), Validators.pattern(/^$|^https?:\/\/.+/i)]],
    otherSocialProfileUrl: ['', [Validators.maxLength(500), Validators.pattern(/^$|^https?:\/\/.+/i)]],
    contactPerson: ['', Validators.maxLength(150)],
    mobileNumber: ['', [Validators.maxLength(30), Validators.pattern(/^$|^\+?[0-9\s().-]{7,30}$/)]],
    email: ['', [Validators.maxLength(191), Validators.email]],
    city: ['', Validators.maxLength(100)],
    state: ['', Validators.maxLength(100)],
    category: ['' as InfluencerCategory | '', Validators.required],
    followerCount: [0, [Validators.required, Validators.min(0), Validators.max(2147483647)]],
    preferredContactMethod: ['' as InfluencerContactMethod | ''],
    notes: ['', Validators.maxLength(10000)],
  });

  ngOnInit(): void {
    this.influencerId = this.route.snapshot.paramMap.get('id');
    if (this.influencerId) this.loadInfluencer(this.influencerId);
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.saving.set(true);
    this.error.set('');
    const payload: InfluencerFormValue = this.form.getRawValue();
    const request = this.influencerId
      ? this.service.updateInfluencer(this.influencerId, payload)
      : this.service.createInfluencer(payload);
    request.subscribe({
      next: (influencer) => {
        this.saving.set(false);
        this.router.navigate(['/influencers', influencer.id]);
      },
      error: (error: HttpErrorResponse) => {
        this.error.set(this.errorMessage(error));
        this.saving.set(false);
      },
    });
  }

  private loadInfluencer(id: string): void {
    this.loading.set(true);
    this.service.getInfluencer(id).subscribe({
      next: (influencer: Influencer) => {
        this.displayInfluencerId.set(influencer.influencerId);
        this.form.patchValue({
          name: influencer.name,
          instagramUsername: influencer.instagramUsername || '',
          instagramProfileUrl: influencer.instagramProfileUrl || '',
          otherSocialProfileUrl: influencer.otherSocialProfileUrl || '',
          contactPerson: influencer.contactPerson || '',
          mobileNumber: influencer.mobileNumber || '',
          email: influencer.email || '',
          city: influencer.city || '',
          state: influencer.state || '',
          category: influencer.category,
          followerCount: influencer.followerCount,
          preferredContactMethod: influencer.preferredContactMethod || '',
          notes: influencer.notes || '',
        });
        this.loading.set(false);
      },
      error: (error: HttpErrorResponse) => {
        this.error.set(this.errorMessage(error));
        this.loading.set(false);
      },
    });
  }

  private errorMessage(error: HttpErrorResponse): string {
    if (error.status === 403) return 'You do not have permission for this influencer action.';
    const message = error.error?.message;
    return Array.isArray(message) ? message.join(', ') : message || 'Could not save the influencer.';
  }
}
