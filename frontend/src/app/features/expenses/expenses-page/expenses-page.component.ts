import { CommonModule } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterModule } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { HasPermissionDirective } from '../../../core/directives/has-permission.directive';
import { ExpensesService } from '../../../core/services/expenses.service';
import { Expense, ExpenseCategory, ExpenseSummary, RecurringExpense } from '../../../core/models/expense.model';

@Component({
  selector: 'app-expenses-page',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, MatButtonModule, MatIconModule, HasPermissionDirective],
  templateUrl: './expenses-page.component.html',
  styleUrl: './expenses-page.component.scss',
})
export class ExpensesPageComponent implements OnInit {
  private readonly service = inject(ExpensesService);
  private readonly route = inject(ActivatedRoute);

  tab = signal('overview');
  loading = signal(false);
  saving = signal(false);
  error = signal('');
  message = signal('');
  summary = signal<ExpenseSummary | null>(null);
  expenses = signal<Expense[]>([]);
  categories = signal<ExpenseCategory[]>([]);
  recurring = signal<RecurringExpense[]>([]);
  monthlyReport = signal<any>(null);
  yearlyReport = signal<any>(null);

  selectedYear = new Date().getFullYear();
  selectedMonth = new Date().getMonth() + 1;
  page = 1;
  totalPages = 1;
  search = '';
  categoryFilter = '';
  methodFilter = '';
  yearFilter = '';
  monthFilter = '';

  editingExpenseId: string | null = null;
  receipt: File | undefined;
  expenseForm = this.emptyExpenseForm();
  categoryForm = { name: '', description: '' };
  editingCategoryId: string | null = null;
  recurringForm = this.emptyRecurringForm();
  editingRecurringId: string | null = null;
  paymentMethods = ['CASH', 'UPI', 'BANK_TRANSFER', 'CARD', 'OTHER'];
  frequencies = ['DAILY', 'WEEKLY', 'MONTHLY', 'QUARTERLY', 'YEARLY'];

  ngOnInit(): void {
    this.loadCategories();
    const linkedExpense = this.route.snapshot.queryParamMap.get('search');
    if (linkedExpense) {
      this.search = linkedExpense;
      this.tab.set('expenses');
      this.loadExpenses();
    } else {
      this.loadOverview();
    }
  }

  setTab(tab: string): void {
    this.tab.set(tab);
    this.error.set('');
    this.message.set('');
    if (tab === 'overview') this.loadOverview();
    if (tab === 'expenses') this.loadExpenses();
    if (tab === 'categories') this.loadCategories();
    if (tab === 'recurring') this.loadRecurring();
    if (tab === 'reports') this.loadReports();
  }

  loadOverview(): void {
    this.loading.set(true);
    this.service.getSummary(this.selectedYear).subscribe({
      next: (value) => { this.summary.set(value); this.loading.set(false); },
      error: (error) => { this.loading.set(false); this.error.set(this.errorMessage(error)); },
    });
  }

  loadCategories(): void {
    this.service.getCategories(true).subscribe({
      next: (value) => this.categories.set(value),
      error: (error) => this.error.set(this.errorMessage(error)),
    });
  }

  loadExpenses(): void {
    this.loading.set(true);
    this.service.list({
      page: this.page,
      limit: 20,
      search: this.search,
      categoryId: this.categoryFilter,
      paymentMethod: this.methodFilter,
      year: this.yearFilter,
      month: this.monthFilter,
    }).subscribe({
      next: (value) => {
        this.expenses.set(value.data);
        this.totalPages = value.meta.totalPages;
        this.loading.set(false);
      },
      error: (error) => { this.loading.set(false); this.error.set(this.errorMessage(error)); },
    });
  }

  loadRecurring(): void {
    this.loading.set(true);
    this.service.getRecurring().subscribe({
      next: (value) => { this.recurring.set(value); this.loading.set(false); },
      error: (error) => { this.loading.set(false); this.error.set(this.errorMessage(error)); },
    });
  }

  loadReports(): void {
    this.loading.set(true);
    const filters = { year: this.selectedYear, month: this.selectedMonth };
    this.service.monthlyReport(filters).subscribe({
      next: (monthly) => {
        this.monthlyReport.set(monthly);
        this.service.yearlyReport({ year: this.selectedYear }).subscribe({
          next: (yearly) => { this.yearlyReport.set(yearly); this.loading.set(false); },
          error: (error) => { this.loading.set(false); this.error.set(this.errorMessage(error)); },
        });
      },
      error: (error) => { this.loading.set(false); this.error.set(this.errorMessage(error)); },
    });
  }

  saveExpense(): void {
    if (!this.expenseForm.title || !this.expenseForm.categoryId || Number(this.expenseForm.amount) <= 0) {
      this.error.set('Enter an expense title, category, and amount greater than zero.');
      return;
    }
    this.saving.set(true);
    this.error.set('');
    const payload = { ...this.expenseForm, amount: Number(this.expenseForm.amount) };
    const request = this.editingExpenseId
      ? this.service.update(this.editingExpenseId, payload, this.receipt)
      : this.service.create(payload, this.receipt);
    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.message.set(this.editingExpenseId ? 'Expense updated.' : 'Expense saved.');
        this.resetExpenseForm();
        this.loadOverview();
        if (this.tab() === 'expenses') this.loadExpenses();
      },
      error: (error) => { this.saving.set(false); this.error.set(this.errorMessage(error)); },
    });
  }

  editExpense(expense: Expense): void {
    this.editingExpenseId = expense.id;
    this.expenseForm = {
      title: expense.title,
      categoryId: expense.categoryId,
      amount: expense.amount,
      expenseDate: expense.expenseDate.slice(0, 10),
      paymentMethod: expense.paymentMethod,
      notes: expense.notes || '',
    };
  }

  resetExpenseForm(): void {
    this.editingExpenseId = null;
    this.receipt = undefined;
    this.expenseForm = this.emptyExpenseForm();
  }

  onReceipt(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.receipt = input.files?.[0];
  }

  deleteExpense(expense: Expense): void {
    if (!window.confirm(`Delete expense "${expense.title}"?`)) return;
    this.service.delete(expense.id).subscribe({
      next: () => { this.message.set('Expense deleted.'); this.loadExpenses(); this.loadOverview(); },
      error: (error) => this.error.set(this.errorMessage(error)),
    });
  }

  confirmExpense(expense: Expense): void {
    this.service.confirm(expense.id, {
      expenseDate: expense.expenseDate.slice(0, 10),
      paymentMethod: expense.paymentMethod,
    }).subscribe({
      next: () => { this.message.set('Expense marked as paid and confirmed.'); this.loadExpenses(); this.loadOverview(); },
      error: (error) => this.error.set(this.errorMessage(error)),
    });
  }

  saveCategory(): void {
    if (!this.categoryForm.name.trim()) return;
    this.saving.set(true);
    const request = this.editingCategoryId
      ? this.service.updateCategory(this.editingCategoryId, this.categoryForm)
      : this.service.createCategory(this.categoryForm);
    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.categoryForm = { name: '', description: '' };
        this.editingCategoryId = null;
        this.message.set('Expense category saved.');
        this.loadCategories();
      },
      error: (error) => { this.saving.set(false); this.error.set(this.errorMessage(error)); },
    });
  }

  editCategory(category: ExpenseCategory): void {
    this.editingCategoryId = category.id;
    this.categoryForm = { name: category.name, description: category.description || '' };
  }

  toggleCategory(category: ExpenseCategory): void {
    this.service.setCategoryStatus(category.id, !category.isActive).subscribe({
      next: () => this.loadCategories(),
      error: (error) => this.error.set(this.errorMessage(error)),
    });
  }

  saveRecurring(): void {
    this.saving.set(true);
    const payload = { ...this.recurringForm, amount: Number(this.recurringForm.amount) };
    const request = this.editingRecurringId
      ? this.service.updateRecurring(this.editingRecurringId, payload)
      : this.service.createRecurring(payload);
    request.subscribe({
      next: () => {
        this.saving.set(false);
        this.message.set('Recurring expense saved.');
        this.recurringForm = this.emptyRecurringForm();
        this.editingRecurringId = null;
        this.loadRecurring();
      },
      error: (error) => { this.saving.set(false); this.error.set(this.errorMessage(error)); },
    });
  }

  editRecurring(item: RecurringExpense): void {
    this.editingRecurringId = item.id;
    this.recurringForm = {
      title: item.title,
      categoryId: item.categoryId,
      amount: item.amount,
      paymentMethod: item.paymentMethod,
      frequency: item.frequency,
      startDate: item.startDate.slice(0, 10),
      nextDueDate: item.nextDueDate.slice(0, 10),
      endDate: item.endDate?.slice(0, 10) || '',
      notes: item.notes || '',
      isActive: item.isActive,
    };
  }

  toggleRecurring(item: RecurringExpense): void {
    this.service.setRecurringStatus(item.id, !item.isActive).subscribe({
      next: () => this.loadRecurring(),
      error: (error) => this.error.set(this.errorMessage(error)),
    });
  }

  confirmRecurring(item: RecurringExpense): void {
    this.service.confirmRecurring(item.id, { paymentMethod: item.paymentMethod }).subscribe({
      next: () => { this.message.set('Recurring expense confirmed as paid.'); this.loadRecurring(); },
      error: (error) => this.error.set(this.errorMessage(error)),
    });
  }

  viewAttachment(expense: Expense): void {
    this.service.getAttachment(expense.id).subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        window.open(url, '_blank', 'noopener');
      },
      error: (error) => this.error.set(this.errorMessage(error)),
    });
  }

  downloadReport(format: 'excel' | 'csv'): void {
    const values = { year: this.selectedYear, month: this.selectedMonth };
    const request = format === 'excel'
      ? this.service.exportExcel(values)
      : this.service.exportCsv(values);
    request.subscribe({
      next: (blob) => {
        const extension = format === 'excel' ? 'xlsx' : 'csv';
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `DAMIRA_Expenses_${this.selectedYear}_${this.selectedMonth}.${extension}`;
        link.click();
        URL.revokeObjectURL(url);
      },
      error: (error) => this.error.set(this.errorMessage(error)),
    });
  }

  creator(expense: Expense): string {
    if (expense.createdBy?.employee) {
      return `${expense.createdBy.employee.firstName} ${expense.createdBy.employee.lastName}`;
    }
    return expense.createdBy?.username || '—';
  }

  rupees(value: number): string {
    return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 2 }).format(value || 0);
  }

  maxMonthly(items: { total: number }[]): number {
    return items.reduce((maximum, item) => Math.max(maximum, item.total), 0);
  }

  barHeight(total: number, items: { total: number }[]): number {
    if (!total) return 0;
    const maximum = this.maxMonthly(items);
    return maximum > 0 ? Math.max(8, (total / maximum) * 100) : 0;
  }

  private emptyExpenseForm() {
    return {
      title: '',
      categoryId: '',
      amount: 0,
      expenseDate: new Date().toISOString().slice(0, 10),
      paymentMethod: 'UPI',
      notes: '',
    };
  }

  private emptyRecurringForm() {
    return {
      title: '',
      categoryId: '',
      amount: 0,
      paymentMethod: 'UPI',
      frequency: 'MONTHLY',
      startDate: new Date().toISOString().slice(0, 10),
      nextDueDate: new Date().toISOString().slice(0, 10),
      endDate: '',
      notes: '',
      isActive: true,
    };
  }

  private errorMessage(error: HttpErrorResponse): string {
    if (error.status === 403) return 'You do not have permission for this expense action.';
    const message = error.error?.message;
    return Array.isArray(message) ? message.join(', ') : message || 'The expense request failed. Please try again.';
  }
}
