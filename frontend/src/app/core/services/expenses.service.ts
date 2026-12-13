import { inject, Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  Expense,
  ExpenseCategory,
  ExpenseListMeta,
  ExpenseSummary,
  RecurringExpense,
} from '../models/expense.model';

@Injectable({ providedIn: 'root' })
export class ExpensesService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/expenses`;
  private readonly categoryUrl = `${environment.apiUrl}/expense-categories`;
  private readonly recurringUrl = `${environment.apiUrl}/recurring-expenses`;

  getSummary(year?: number): Observable<ExpenseSummary> {
    return this.http.get<ExpenseSummary>(`${this.apiUrl}/summary`, { params: year ? { year: String(year) } : undefined });
  }

  list(values: Record<string, string | number | undefined>): Observable<{ data: Expense[]; meta: ExpenseListMeta }> {
    return this.http.get<{ data: Expense[]; meta: ExpenseListMeta }>(this.apiUrl, { params: this.params(values) });
  }

  get(id: string): Observable<Expense> {
    return this.http.get<Expense>(`${this.apiUrl}/${id}`);
  }

  create(payload: Record<string, unknown>, file?: File): Observable<Expense> {
    const body = this.formData(payload, file);
    return this.http.post<Expense>(this.apiUrl, body);
  }

  update(id: string, payload: Record<string, unknown>, file?: File): Observable<Expense> {
    return this.http.put<Expense>(`${this.apiUrl}/${id}`, this.formData(payload, file));
  }

  confirm(id: string, payload: { expenseDate?: string; paymentMethod?: string }): Observable<Expense> {
    return this.http.post<Expense>(`${this.apiUrl}/${id}/confirm`, payload);
  }

  delete(id: string): Observable<{ success: boolean }> {
    return this.http.delete<{ success: boolean }>(`${this.apiUrl}/${id}`);
  }

  getCategories(includeInactive = true): Observable<ExpenseCategory[]> {
    return this.http.get<ExpenseCategory[]>(this.categoryUrl, { params: { includeInactive: String(includeInactive) } });
  }

  createCategory(payload: { name: string; description?: string }): Observable<ExpenseCategory> {
    return this.http.post<ExpenseCategory>(this.categoryUrl, payload);
  }

  updateCategory(id: string, payload: { name?: string; description?: string }): Observable<ExpenseCategory> {
    return this.http.put<ExpenseCategory>(`${this.categoryUrl}/${id}`, payload);
  }

  setCategoryStatus(id: string, isActive: boolean): Observable<ExpenseCategory> {
    return this.http.patch<ExpenseCategory>(`${this.categoryUrl}/${id}/status`, { isActive });
  }

  getRecurring(): Observable<RecurringExpense[]> {
    return this.http.get<RecurringExpense[]>(this.recurringUrl);
  }

  createRecurring(payload: Record<string, unknown>): Observable<RecurringExpense> {
    return this.http.post<RecurringExpense>(this.recurringUrl, payload);
  }

  updateRecurring(id: string, payload: Record<string, unknown>): Observable<RecurringExpense> {
    return this.http.put<RecurringExpense>(`${this.recurringUrl}/${id}`, payload);
  }

  setRecurringStatus(id: string, isActive: boolean): Observable<RecurringExpense> {
    return this.http.patch<RecurringExpense>(`${this.recurringUrl}/${id}/status`, { isActive });
  }

  confirmRecurring(id: string, payload: { expenseDate?: string; paymentMethod?: string }): Observable<Expense> {
    return this.http.post<Expense>(`${this.recurringUrl}/${id}/confirm`, payload);
  }

  monthlyReport(values: Record<string, string | number | undefined>): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}/reports/monthly`, { params: this.params(values) });
  }

  yearlyReport(values: Record<string, string | number | undefined>): Observable<any> {
    return this.http.get<any>(`${this.apiUrl}/reports/yearly`, { params: this.params(values) });
  }

  exportExcel(values: Record<string, string | number | undefined>): Observable<Blob> {
    return this.http.get(`${this.apiUrl}/export/excel`, {
      params: this.params(values),
      responseType: 'blob',
    });
  }

  exportCsv(values: Record<string, string | number | undefined>): Observable<Blob> {
    return this.http.get(`${this.apiUrl}/export/csv`, {
      params: this.params(values),
      responseType: 'blob',
    });
  }

  getAttachment(id: string): Observable<Blob> {
    return this.http.get(`${this.apiUrl}/${id}/attachment`, { responseType: 'blob' });
  }

  private formData(payload: Record<string, unknown>, file?: File): FormData {
    const body = new FormData();
    Object.entries(payload).forEach(([key, value]) => {
      if (value !== undefined && value !== null && value !== '') body.append(key, String(value));
    });
    if (file) body.append('file', file);
    return body;
  }

  private params(values: Record<string, string | number | undefined>): HttpParams {
    let params = new HttpParams();
    Object.entries(values).forEach(([key, value]) => {
      if (value !== undefined && value !== '') params = params.set(key, String(value));
    });
    return params;
  }
}
