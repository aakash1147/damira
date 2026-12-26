export interface ExpenseCategory {
  id: string;
  name: string;
  code: string;
  description?: string;
  isActive: boolean;
  _count?: { expenses: number };
}

export interface Expense {
  id: string;
  expenseNumber: string;
  title: string;
  categoryId: string;
  amount: number;
  expenseDate: string;
  paymentMethod: string;
  notes?: string;
  attachmentPath?: string;
  attachmentName?: string;
  isConfirmed: boolean;
  confirmedAt?: string;
  category?: ExpenseCategory;
  createdBy?: { username: string; employee?: { firstName: string; lastName: string } };
  recurringExpense?: { id: string; title: string };
  influencerPayment?: {
    id: string;
    influencer: { id: string; name: string };
  };
}

export interface RecurringExpense {
  id: string;
  title: string;
  categoryId: string;
  amount: number;
  paymentMethod: string;
  frequency: 'DAILY' | 'WEEKLY' | 'MONTHLY' | 'QUARTERLY' | 'YEARLY';
  startDate: string;
  nextDueDate: string;
  endDate?: string;
  notes?: string;
  isActive: boolean;
  category?: ExpenseCategory;
  expenses?: Expense[];
}

export interface ExpenseSummary {
  year: number;
  totalMonth: number;
  totalYear: number;
  today: number;
  entryCount: number;
  highestCategory: { name: string; total: number } | null;
  averageMonthly: number;
  monthly: { month: number; total: number }[];
  categoryBreakdown: { categoryId: string; name: string; total: number }[];
  recent: Expense[];
}

export interface ExpenseListMeta {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
