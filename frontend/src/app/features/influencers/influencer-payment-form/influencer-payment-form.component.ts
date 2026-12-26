import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import {
  CreateInfluencerPaymentPayload,
  InfluencerPayment,
  InfluencerPaymentFormValue,
  InfluencerPaymentMethod,
  InfluencerPaymentOption,
  InfluencerPaymentPurpose,
} from '../../../core/models/influencer.model';
import { InfluencersService } from '../../../core/services/influencers.service';
import { INFLUENCER_PAYMENT_METHODS, INFLUENCER_PAYMENT_PURPOSES } from '../influencer-options';

interface StoredSubmission {
  key: string;
  payload: string;
}

@Component({
  selector: 'app-influencer-payment-form',
  standalone: true,
  imports: [CommonModule, FormsModule, ReactiveFormsModule, RouterModule, MatButtonModule, MatIconModule],
  templateUrl: './influencer-payment-form.component.html',
  styleUrl: './influencer-payment-form.component.scss',
})
export class InfluencerPaymentFormComponent implements OnInit {
  private readonly fb = inject(NonNullableFormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly service = inject(InfluencersService);
  private readonly storageKey = 'damira-influencer-payment-submission';
  private pendingLoads = 0;

  readonly methods = INFLUENCER_PAYMENT_METHODS;
  readonly purposes = INFLUENCER_PAYMENT_PURPOSES;
  readonly influencers = signal<InfluencerPaymentOption[]>([]);
  readonly currentPayment = signal<InfluencerPayment | null>(null);
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly fileError = signal('');
  readonly receipt = signal<File | null>(null);
  influencerSearch = '';
  paymentId: string | null = null;
  private idempotencyKey: string | null = null;

  readonly form = this.fb.group({
    influencerId: ['', Validators.required],
    paymentDate: [this.localDate(), Validators.required],
    amount: [0, [Validators.required, Validators.min(0.01), Validators.max(1_000_000_000_000)]],
    paymentMethod: ['UPI' as InfluencerPaymentMethod, Validators.required],
    referenceNumber: ['', Validators.maxLength(191)],
    purpose: ['' as InfluencerPaymentPurpose | '', Validators.required],
    campaignName: ['', Validators.maxLength(191)],
    notes: ['', Validators.maxLength(10000)],
  });

  ngOnInit(): void {
    this.paymentId = this.route.snapshot.paramMap.get('paymentId');
    this.pendingLoads = this.paymentId ? 2 : 1;
    this.loading.set(true);
    this.loadInfluencers();
    if (this.paymentId) this.loadPayment(this.paymentId);
    else {
      const influencerId = this.route.snapshot.queryParamMap.get('influencerId');
      if (influencerId) this.form.controls.influencerId.setValue(influencerId);
    }
  }

  save(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.error.set('');
    this.saving.set(true);
    const raw = this.form.getRawValue();
    const payload: InfluencerPaymentFormValue = {
      ...raw,
      amount: Number(raw.amount),
      purpose: raw.purpose as InfluencerPaymentPurpose,
    };
    if (this.paymentId) {
      this.service.updatePayment(this.paymentId, payload, this.receipt() || undefined).subscribe({
        next: (payment) => {
          this.saving.set(false);
          this.router.navigate(['/influencers/payments', payment.id], {
            queryParams: { saved: 'updated' },
          });
        },
        error: (error: HttpErrorResponse) => { this.error.set(this.errorMessage(error)); this.saving.set(false); },
      });
      return;
    }

    const createPayload: CreateInfluencerPaymentPayload = {
      ...payload,
      purpose: payload.purpose || '',
      idempotencyKey: this.submissionKey(payload),
    };
    this.service.createPayment(createPayload, this.receipt() || undefined).subscribe({
      next: (payment) => {
        this.clearSubmissionKey();
        this.saving.set(false);
        this.router.navigate(['/influencers/payments', payment.id], {
          queryParams: { saved: 'created' },
        });
      },
      error: (error: HttpErrorResponse) => {
        this.error.set(this.errorMessage(error));
        this.saving.set(false);
      },
    });
  }

  onReceiptChange(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0] || null;
    this.fileError.set('');
    if (file && !['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(file.type)) {
      this.fileError.set('Choose a JPG, PNG, WebP, or PDF receipt.');
      input.value = '';
      this.receipt.set(null);
      return;
    }
    if (file && file.size > 10 * 1024 * 1024) {
      this.fileError.set('Receipt files must be 10 MB or smaller.');
      input.value = '';
      this.receipt.set(null);
      return;
    }
    this.receipt.set(file);
  }

  searchInfluencers(): void {
    this.service.getPaymentOptions({
      page: 1,
      limit: 100,
      search: this.influencerSearch.trim() || undefined,
    }).subscribe({
      next: (result) => this.setInfluencers(result.data),
      error: (error: HttpErrorResponse) => this.error.set(this.errorMessage(error)),
    });
  }

  get isEdit(): boolean {
    return Boolean(this.paymentId);
  }

  private loadInfluencers(): void {
    this.service.getPaymentOptions({ page: 1, limit: 100 }).subscribe({
      next: (result) => {
        this.setInfluencers(result.data);
        const selectedId = this.form.controls.influencerId.value;
        if (selectedId && !this.influencers().some((item) => item.id === selectedId) && !this.currentPayment()) {
          this.pendingLoads += 1;
          this.service.getPaymentOption(selectedId).subscribe({
            next: (option) => {
              this.influencers.set([...this.influencers(), option]);
              this.finishLoading();
            },
            error: (error: HttpErrorResponse) => {
              this.error.set(this.errorMessage(error));
              this.form.controls.influencerId.setValue('');
              this.finishLoading();
            },
          });
        }
        this.finishLoading();
      },
      error: (error: HttpErrorResponse) => { this.error.set(this.errorMessage(error)); this.finishLoading(); },
    });
  }

  private setInfluencers(results: InfluencerPaymentOption[]): void {
    let values = results;
    const selectedId = this.form.controls.influencerId.value;
    const selected = this.influencers().find((item) => item.id === selectedId);
    if (selected && !values.some((item) => item.id === selected.id)) values = [...values, selected];
    const payment = this.currentPayment();
    if (payment && !values.some((item) => item.id === payment.influencer.id)) {
      values = [...values, this.influencerOption(payment.influencer)];
    }
    this.influencers.set(values);
  }

  private loadPayment(id: string): void {
    this.service.getPayment(id).subscribe({
      next: (payment) => {
        this.currentPayment.set(payment);
        this.form.patchValue({
          influencerId: payment.influencer.id,
          paymentDate: payment.paymentDate.slice(0, 10),
          amount: payment.amount,
          paymentMethod: payment.paymentMethod,
          referenceNumber: payment.referenceNumber || '',
          purpose: payment.purpose,
          campaignName: payment.campaignName || '',
          notes: payment.notes || '',
        });
        const influencers = this.influencers();
        if (influencers.length && !influencers.some((item) => item.id === payment.influencer.id)) {
          this.influencers.set([...influencers, this.influencerOption(payment.influencer)]);
        }
        this.finishLoading();
      },
      error: (error: HttpErrorResponse) => { this.error.set(this.errorMessage(error)); this.finishLoading(); },
    });
  }

  private influencerOption(value: InfluencerPayment['influencer']): InfluencerPaymentOption {
    return value;
  }

  private submissionKey(payload: InfluencerPaymentFormValue): string {
    const serialized = JSON.stringify(payload);
    const storedValue = sessionStorage.getItem(this.storageKey);
    let stored: StoredSubmission | null = null;
    if (storedValue) {
      try {
        stored = JSON.parse(storedValue) as StoredSubmission;
      } catch {
        sessionStorage.removeItem(this.storageKey);
      }
    }
    if (!stored || stored.payload !== serialized) {
      stored = { key: crypto.randomUUID(), payload: serialized };
      sessionStorage.setItem(this.storageKey, JSON.stringify(stored));
    }
    this.idempotencyKey = stored.key;
    return stored.key;
  }

  private clearSubmissionKey(): void {
    const storedValue = sessionStorage.getItem(this.storageKey);
    if (!this.idempotencyKey || !storedValue) return;
    try {
      const stored = JSON.parse(storedValue) as StoredSubmission;
      if (stored.key === this.idempotencyKey) sessionStorage.removeItem(this.storageKey);
    } catch {
      sessionStorage.removeItem(this.storageKey);
    }
  }

  private localDate(): string {
    const today = new Date();
    return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
  }

  private finishLoading(): void {
    this.pendingLoads -= 1;
    if (this.pendingLoads === 0) this.loading.set(false);
  }

  private errorMessage(error: HttpErrorResponse): string {
    if (error.status === 403) return 'You do not have permission to manage influencer payments.';
    const message = error.error?.message;
    return Array.isArray(message) ? message.join(', ') : message || 'Could not save the influencer payment.';
  }
}
