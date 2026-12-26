import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  Influencer,
  InfluencerDetail,
  InfluencerFormValue,
  InfluencerListItem,
  InfluencerOverview,
  InfluencerPage,
  InfluencerPaymentOption,
  InfluencerPayment,
  InfluencerPaymentFormValue,
  CreateInfluencerPaymentPayload,
} from '../models/influencer.model';

@Injectable({ providedIn: 'root' })
export class InfluencersService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/influencers`;

  getOverview(): Observable<InfluencerOverview> {
    return this.http.get<InfluencerOverview>(`${this.apiUrl}/overview`);
  }

  listInfluencers(query: Record<string, string | number | undefined>): Observable<InfluencerPage<InfluencerListItem>> {
    return this.http.get<InfluencerPage<InfluencerListItem>>(this.apiUrl, { params: this.params(query) });
  }

  getPaymentOptions(query: Record<string, string | number | undefined>): Observable<InfluencerPage<InfluencerPaymentOption>> {
    return this.http.get<InfluencerPage<InfluencerPaymentOption>>(`${this.apiUrl}/payment-options`, { params: this.params(query) });
  }

  getPaymentOption(id: string): Observable<InfluencerPaymentOption> {
    return this.http.get<InfluencerPaymentOption>(`${this.apiUrl}/payment-options/${id}`);
  }

  getInfluencer(id: string): Observable<InfluencerDetail> {
    return this.http.get<InfluencerDetail>(`${this.apiUrl}/${id}`);
  }

  createInfluencer(payload: InfluencerFormValue): Observable<Influencer> {
    return this.http.post<Influencer>(this.apiUrl, payload);
  }

  updateInfluencer(id: string, payload: InfluencerFormValue): Observable<Influencer> {
    return this.http.put<Influencer>(`${this.apiUrl}/${id}`, payload);
  }

  setInfluencerStatus(id: string, status: 'ACTIVE' | 'INACTIVE'): Observable<Influencer> {
    return this.http.patch<Influencer>(`${this.apiUrl}/${id}/status`, { status });
  }

  getPayments(query: Record<string, string | number | undefined>): Observable<InfluencerPage<InfluencerPayment>> {
    return this.http.get<InfluencerPage<InfluencerPayment>>(`${this.apiUrl}/payments`, { params: this.params(query) });
  }

  getInfluencerPayments(
    id: string,
    query: Record<string, string | number | undefined>,
  ): Observable<InfluencerPage<InfluencerPayment>> {
    return this.http.get<InfluencerPage<InfluencerPayment>>(`${this.apiUrl}/${id}/payments`, { params: this.params(query) });
  }

  getPayment(id: string): Observable<InfluencerPayment> {
    return this.http.get<InfluencerPayment>(`${this.apiUrl}/payments/${id}`);
  }

  createPayment(payload: CreateInfluencerPaymentPayload, file?: File): Observable<InfluencerPayment> {
    return this.http.post<InfluencerPayment>(`${this.apiUrl}/payments`, this.formData(payload, file));
  }

  updatePayment(id: string, payload: InfluencerPaymentFormValue, file?: File): Observable<InfluencerPayment> {
    return this.http.put<InfluencerPayment>(`${this.apiUrl}/payments/${id}`, this.formData(payload, file));
  }

  private formData(payload: object, file?: File): FormData {
    const formData = new FormData();
    Object.entries(payload).forEach(([key, value]) => {
      if (value !== undefined && value !== null) formData.append(key, String(value));
    });
    if (file) formData.append('file', file);
    return formData;
  }

  private params(values: Record<string, string | number | undefined>): HttpParams {
    let params = new HttpParams();
    Object.entries(values).forEach(([key, value]) => {
      if (value !== undefined && value !== '') params = params.set(key, String(value));
    });
    return params;
  }
}
