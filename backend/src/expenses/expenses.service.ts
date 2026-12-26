import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PaymentMethod, Prisma, RecurringExpenseFrequency } from '@prisma/client';
import * as ExcelJS from 'exceljs';
import { AuditLogsService } from '../audit-logs/audit-logs.service';
import { PrismaService } from '../database/prisma.service';
import {
  ConfirmExpenseDto,
  CreateExpenseCategoryDto,
  CreateExpenseDto,
  CreateRecurringExpenseDto,
  ExpenseQueryDto,
  UpdateExpenseCategoryDto,
  UpdateExpenseDto,
  UpdateRecurringExpenseDto,
} from './dto/expense.dto';

export interface InfluencerExpenseInput {
  influencerName: string;
  amount: number;
  paymentDate: Date;
  paymentMethod: PaymentMethod;
  purpose: string;
  campaignName?: string | null;
  referenceNumber?: string | null;
  notes?: string | null;
  userId: string;
  file?: Express.Multer.File;
}

@Injectable()
export class ExpensesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogsService,
  ) {}

  private amount(value: Prisma.Decimal | number | null | undefined): number {
    return value == null ? 0 : Number(value);
  }

  private startOfDay(value = new Date()) {
    const date = new Date(value);
    date.setHours(0, 0, 0, 0);
    return date;
  }

  private endOfDay(value = new Date()) {
    const date = new Date(value);
    date.setHours(23, 59, 59, 999);
    return date;
  }

  private nextDate(date: Date, frequency: RecurringExpenseFrequency) {
    const next = new Date(date);
    if (frequency === 'DAILY') next.setDate(next.getDate() + 1);
    if (frequency === 'WEEKLY') next.setDate(next.getDate() + 7);
    if (frequency === 'MONTHLY') next.setMonth(next.getMonth() + 1);
    if (frequency === 'QUARTERLY') next.setMonth(next.getMonth() + 3);
    if (frequency === 'YEARLY') next.setFullYear(next.getFullYear() + 1);
    return next;
  }

  private expenseNumber() {
    const date = new Date();
    const stamp = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`;
    return `EXP-${stamp}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
  }

  private categoryCode(name: string) {
    return name
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 50);
  }

  async findCategories(includeInactive: boolean) {
    return this.prisma.expenseCategory.findMany({
      where: includeInactive ? {} : { isActive: true },
      orderBy: { name: 'asc' },
      include: { _count: { select: { expenses: true } } },
    });
  }

  async createCategory(dto: CreateExpenseCategoryDto, userId: string) {
    const code = this.categoryCode(dto.name);
    if (!code) throw new BadRequestException('A valid category name is required.');
    const existing = await this.prisma.expenseCategory.findFirst({
      where: { OR: [{ name: dto.name }, { code }] },
    });
    if (existing) throw new BadRequestException('An expense category with this name already exists.');
    const category = await this.prisma.expenseCategory.create({
      data: { name: dto.name, code, description: dto.description || null },
    });
    await this.audit.log({ userId, action: 'CREATE', module: 'EXPENSE_CATEGORIES', recordId: category.id, newValues: category });
    return category;
  }

  async updateCategory(id: string, dto: UpdateExpenseCategoryDto, userId: string) {
    const oldCategory = await this.prisma.expenseCategory.findUnique({ where: { id } });
    if (!oldCategory) throw new NotFoundException('Expense category not found.');
    const data: any = {};
    if (dto.name !== undefined) {
      const code = this.categoryCode(dto.name);
      const duplicate = await this.prisma.expenseCategory.findFirst({
        where: { id: { not: id }, OR: [{ name: dto.name }, { code }] },
      });
      if (duplicate) throw new BadRequestException('An expense category with this name already exists.');
      data.name = dto.name;
      data.code = code;
    }
    if (dto.description !== undefined) data.description = dto.description;
    const category = await this.prisma.expenseCategory.update({ where: { id }, data });
    await this.audit.log({ userId, action: 'UPDATE', module: 'EXPENSE_CATEGORIES', recordId: id, oldValues: oldCategory, newValues: category });
    return category;
  }

  async setCategoryStatus(id: string, isActive: boolean, userId: string) {
    const oldCategory = await this.prisma.expenseCategory.findUnique({ where: { id } });
    if (!oldCategory) throw new NotFoundException('Expense category not found.');
    const category = await this.prisma.expenseCategory.update({ where: { id }, data: { isActive } });
    await this.audit.log({ userId, action: isActive ? 'ACTIVATE' : 'DEACTIVATE', module: 'EXPENSE_CATEGORIES', recordId: id, oldValues: oldCategory, newValues: category });
    return category;
  }

  private buildWhere(query: ExpenseQueryDto) {
    const where: any = { deletedAt: null };
    if (query.search) {
      where.OR = [
        { title: { contains: query.search } },
        { expenseNumber: { contains: query.search } },
      ];
    }
    if (query.categoryId) where.categoryId = query.categoryId;
    if (query.paymentMethod) where.paymentMethod = query.paymentMethod;
    if (query.year) {
      const month = query.month ? query.month - 1 : 0;
      const start = new Date(query.year, month, 1);
      const end = query.month
        ? new Date(query.year, month + 1, 1)
        : new Date(query.year + 1, 0, 1);
      where.expenseDate = { gte: start, lt: end };
    } else if (query.from || query.to) {
      where.expenseDate = {};
      if (query.from) where.expenseDate.gte = new Date(query.from);
      if (query.to) where.expenseDate.lte = this.endOfDay(new Date(query.to));
    }
    return where;
  }

  async findAll(query: ExpenseQueryDto) {
    await this.generateDueExpenses();
    const page = query.page || 1;
    const limit = query.limit || 20;
    const where = this.buildWhere(query);
    const [data, total] = await Promise.all([
      this.prisma.expense.findMany({
        where,
        skip: (page - 1) * limit,
        take: limit,
        orderBy: [{ expenseDate: 'desc' }, { createdAt: 'desc' }],
        include: {
          category: true,
          createdBy: { select: { id: true, username: true, employee: { select: { firstName: true, lastName: true } } } },
          recurringExpense: { select: { id: true, title: true } },
          influencerPayment: { select: { id: true, influencer: { select: { id: true, name: true } } } },
        },
      }),
      this.prisma.expense.count({ where }),
    ]);
    return { data, meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 } };
  }

  async findById(id: string) {
    const expense = await this.prisma.expense.findFirst({
      where: { id, deletedAt: null },
      include: {
        category: true,
        createdBy: { select: { id: true, username: true, employee: { select: { firstName: true, lastName: true } } } },
        confirmedBy: { select: { id: true, username: true } },
        recurringExpense: true,
        influencerPayment: { select: { id: true, influencer: { select: { id: true, name: true } } } },
      },
    });
    if (!expense) throw new NotFoundException('Expense not found.');
    return expense;
  }

  async create(dto: CreateExpenseDto, userId: string, file?: Express.Multer.File) {
    const category = await this.prisma.expenseCategory.findFirst({ where: { id: dto.categoryId, isActive: true } });
    if (!category) throw new BadRequestException('The selected expense category is inactive or does not exist.');
    const expense = await this.prisma.expense.create({
      data: {
        expenseNumber: this.expenseNumber(),
        title: dto.title,
        categoryId: dto.categoryId,
        amount: dto.amount,
        expenseDate: new Date(dto.expenseDate),
        paymentMethod: dto.paymentMethod,
        notes: dto.notes || null,
        isConfirmed: true,
        confirmedAt: new Date(),
        confirmedById: userId,
        createdById: userId,
        attachmentPath: file ? `uploads/expenses/${file.filename}` : null,
        attachmentName: file?.originalname || null,
        attachmentMimeType: file?.mimetype || null,
        attachmentSize: file?.size || null,
      },
    });
    await this.audit.log({ userId, action: 'CREATE', module: 'EXPENSES', recordId: expense.id, newValues: expense });
    return this.findById(expense.id);
  }

  async update(id: string, dto: UpdateExpenseDto, userId: string, file?: Express.Multer.File) {
    const oldExpense = await this.findById(id);
    await this.assertNotInfluencerPayment(id);
    const category = await this.prisma.expenseCategory.findFirst({ where: { id: dto.categoryId, isActive: true } });
    if (!category) throw new BadRequestException('The selected expense category is inactive or does not exist.');
    const expense = await this.prisma.expense.update({
      where: { id },
      data: {
        title: dto.title,
        categoryId: dto.categoryId,
        amount: dto.amount,
        expenseDate: new Date(dto.expenseDate),
        paymentMethod: dto.paymentMethod,
        notes: dto.notes || null,
        ...(file ? {
          attachmentPath: `uploads/expenses/${file.filename}`,
          attachmentName: file.originalname,
          attachmentMimeType: file.mimetype,
          attachmentSize: file.size,
        } : {}),
      },
    });
    await this.audit.log({ userId, action: 'UPDATE', module: 'EXPENSES', recordId: id, oldValues: oldExpense, newValues: expense });
    return this.findById(id);
  }

  async confirm(id: string, dto: ConfirmExpenseDto, userId: string) {
    const oldExpense = await this.findById(id);
    await this.assertNotInfluencerPayment(id);
    const expense = await this.prisma.expense.update({
      where: { id },
      data: {
        isConfirmed: true,
        confirmedAt: new Date(),
        confirmedById: userId,
        ...(dto.expenseDate ? { expenseDate: new Date(dto.expenseDate) } : {}),
        ...(dto.paymentMethod ? { paymentMethod: dto.paymentMethod } : {}),
      },
    });
    await this.audit.log({ userId, action: 'CONFIRM', module: 'EXPENSES', recordId: id, oldValues: oldExpense, newValues: expense });
    return this.findById(id);
  }

  async remove(id: string, userId: string) {
    const oldExpense = await this.findById(id);
    await this.assertNotInfluencerPayment(id);
    const expense = await this.prisma.expense.update({ where: { id }, data: { deletedAt: new Date() } });
    await this.audit.log({ userId, action: 'DELETE', module: 'EXPENSES', recordId: id, oldValues: oldExpense, newValues: expense });
    return { success: true, id };
  }

  async createInfluencerExpense(tx: Prisma.TransactionClient, input: InfluencerExpenseInput) {
    const category = await this.getInfluencerExpenseCategory(tx);
    return tx.expense.create({
      data: {
        expenseNumber: this.expenseNumber(),
        title: this.influencerExpenseTitle(input),
        categoryId: category.id,
        amount: input.amount,
        expenseDate: input.paymentDate,
        paymentMethod: input.paymentMethod,
        notes: this.influencerExpenseNotes(input),
        isConfirmed: true,
        confirmedAt: new Date(),
        confirmedById: input.userId,
        createdById: input.userId,
        attachmentPath: input.file ? `uploads/expenses/${input.file.filename}` : null,
        attachmentName: input.file?.originalname || null,
        attachmentMimeType: input.file?.mimetype || null,
        attachmentSize: input.file?.size || null,
      },
    });
  }

  async updateInfluencerExpense(
    tx: Prisma.TransactionClient,
    expenseId: string,
    input: InfluencerExpenseInput,
  ) {
    const category = await this.getInfluencerExpenseCategory(tx);
    return tx.expense.update({
      where: { id: expenseId },
      data: {
        title: this.influencerExpenseTitle(input),
        categoryId: category.id,
        amount: input.amount,
        expenseDate: input.paymentDate,
        paymentMethod: input.paymentMethod,
        notes: this.influencerExpenseNotes(input),
        ...(input.file ? {
          attachmentPath: `uploads/expenses/${input.file.filename}`,
          attachmentName: input.file.originalname,
          attachmentMimeType: input.file.mimetype,
          attachmentSize: input.file.size,
        } : {}),
      },
    });
  }

  private async getInfluencerExpenseCategory(tx: Prisma.TransactionClient) {
    const category = await tx.expenseCategory.findFirst({
      where: { OR: [{ code: 'INFLUENCER_EXPENSE' }, { name: 'Influencer Expense' }] },
    });
    if (category) {
      if (category.name !== 'Influencer Expense' || category.code !== 'INFLUENCER_EXPENSE') {
        throw new ConflictException('The Influencer Expense category conflicts with an existing expense category.');
      }
      if (!category.isActive) {
        return tx.expenseCategory.update({ where: { id: category.id }, data: { isActive: true } });
      }
      return category;
    }
    return tx.expenseCategory.create({
      data: {
        name: 'Influencer Expense',
        code: 'INFLUENCER_EXPENSE',
        description: 'Payments made to influencers and creators',
      },
    });
  }

  private influencerExpenseTitle(input: InfluencerExpenseInput): string {
    return `Influencer payment - ${input.influencerName} (${input.purpose.replace(/_/g, ' ').toLowerCase()})`.slice(0, 200);
  }

  private influencerExpenseNotes(input: InfluencerExpenseInput): string {
    return [
      `Influencer: ${input.influencerName}`,
      `Purpose: ${input.purpose.replace(/_/g, ' ')}`,
      input.campaignName ? `Campaign: ${input.campaignName}` : null,
      input.referenceNumber ? `Payment reference: ${input.referenceNumber}` : null,
      input.notes || null,
    ].filter((line): line is string => Boolean(line)).join('\n');
  }

  private async assertNotInfluencerPayment(expenseId: string): Promise<void> {
    const payment = await this.prisma.influencerPayment.findUnique({
      where: { expenseId },
      select: { id: true },
    });
    if (payment) {
      throw new BadRequestException('This expense is linked to an influencer payment. Update it from Influencer Management to keep both records consistent.');
    }
  }

  async createRecurring(dto: CreateRecurringExpenseDto, userId: string) {
    const category = await this.prisma.expenseCategory.findFirst({ where: { id: dto.categoryId, isActive: true } });
    if (!category) throw new BadRequestException('The selected expense category is inactive or does not exist.');
    const startDate = new Date(dto.startDate);
    const recurring = await this.prisma.recurringExpense.create({
      data: {
        title: dto.title,
        categoryId: dto.categoryId,
        amount: dto.amount,
        paymentMethod: dto.paymentMethod,
        frequency: dto.frequency,
        startDate,
        nextDueDate: dto.nextDueDate ? new Date(dto.nextDueDate) : startDate,
        endDate: dto.endDate ? new Date(dto.endDate) : null,
        notes: dto.notes || null,
        isActive: dto.isActive !== false,
        createdById: userId,
      },
    });
    await this.audit.log({ userId, action: 'CREATE', module: 'RECURRING_EXPENSES', recordId: recurring.id, newValues: recurring });
    return recurring;
  }

  async updateRecurring(id: string, dto: UpdateRecurringExpenseDto, userId: string) {
    const oldRecurring = await this.prisma.recurringExpense.findUnique({ where: { id } });
    if (!oldRecurring) throw new NotFoundException('Recurring expense not found.');
    const category = await this.prisma.expenseCategory.findFirst({ where: { id: dto.categoryId, isActive: true } });
    if (!category) throw new BadRequestException('The selected expense category is inactive or does not exist.');
    const recurring = await this.prisma.recurringExpense.update({
      where: { id },
      data: {
        title: dto.title,
        categoryId: dto.categoryId,
        amount: dto.amount,
        paymentMethod: dto.paymentMethod,
        frequency: dto.frequency,
        startDate: new Date(dto.startDate),
        nextDueDate: dto.nextDueDate ? new Date(dto.nextDueDate) : new Date(dto.startDate),
        endDate: dto.endDate ? new Date(dto.endDate) : null,
        notes: dto.notes || null,
        isActive: dto.isActive !== false,
      },
    });
    await this.audit.log({ userId, action: 'UPDATE', module: 'RECURRING_EXPENSES', recordId: id, oldValues: oldRecurring, newValues: recurring });
    return recurring;
  }

  async setRecurringStatus(id: string, isActive: boolean, userId: string) {
    const oldRecurring = await this.prisma.recurringExpense.findUnique({ where: { id } });
    if (!oldRecurring) throw new NotFoundException('Recurring expense not found.');
    const recurring = await this.prisma.recurringExpense.update({ where: { id }, data: { isActive } });
    await this.audit.log({ userId, action: isActive ? 'ACTIVATE' : 'DEACTIVATE', module: 'RECURRING_EXPENSES', recordId: id, oldValues: oldRecurring, newValues: recurring });
    return recurring;
  }

  async findRecurring() {
    return this.prisma.recurringExpense.findMany({
      orderBy: [{ nextDueDate: 'asc' }, { title: 'asc' }],
      include: {
        category: true,
        createdBy: { select: { id: true, username: true } },
        expenses: { where: { deletedAt: null }, orderBy: { expenseDate: 'desc' }, take: 5 },
      },
    });
  }

  async generateDueExpenses() {
    const today = this.endOfDay();
    const recurringList = await this.prisma.recurringExpense.findMany({
      where: { isActive: true, nextDueDate: { lte: today } },
    });
    for (const recurring of recurringList) {
      let due = new Date(recurring.nextDueDate);
      while (due <= today && (!recurring.endDate || due <= recurring.endDate)) {
        const existing = await this.prisma.expense.findFirst({
          where: { recurringExpenseId: recurring.id, expenseDate: due, deletedAt: null },
        });
        if (!existing) {
          await this.prisma.expense.create({
            data: {
              expenseNumber: this.expenseNumber(),
              title: recurring.title,
              categoryId: recurring.categoryId,
              amount: recurring.amount,
              expenseDate: due,
              paymentMethod: recurring.paymentMethod,
              notes: recurring.notes,
              recurringExpenseId: recurring.id,
              isConfirmed: false,
              createdById: recurring.createdById,
            },
          });
        }
        due = this.nextDate(due, recurring.frequency);
      }
      await this.prisma.recurringExpense.update({
        where: { id: recurring.id },
        data: { nextDueDate: due },
      });
    }
  }

  async confirmRecurring(id: string, dto: ConfirmExpenseDto, userId: string) {
    const pending = await this.prisma.expense.findFirst({
      where: { recurringExpenseId: id, isConfirmed: false, deletedAt: null },
      orderBy: { expenseDate: 'asc' },
    });
    if (!pending) throw new BadRequestException('This recurring expense has no pending generated entry.');
    return this.confirm(pending.id, dto, userId);
  }

  async getSummary(year?: number) {
    await this.generateDueExpenses();
    const selectedYear = year || new Date().getFullYear();
    const now = new Date();
    const monthStart = new Date(selectedYear, now.getMonth(), 1);
    const monthEnd = new Date(selectedYear, now.getMonth() + 1, 1);
    const yearStart = new Date(selectedYear, 0, 1);
    const yearEnd = new Date(selectedYear + 1, 0, 1);

    const confirmedWhere = { deletedAt: null, isConfirmed: true };
    const [monthExpenses, yearExpenses, todayExpenses, categoryTotals, monthlyRows] = await Promise.all([
      this.prisma.expense.findMany({ where: { ...confirmedWhere, expenseDate: { gte: monthStart, lt: monthEnd } } }),
      this.prisma.expense.findMany({ where: { ...confirmedWhere, expenseDate: { gte: yearStart, lt: yearEnd } } }),
      this.prisma.expense.findMany({ where: { ...confirmedWhere, expenseDate: { gte: this.startOfDay(), lte: this.endOfDay() } } }),
      this.prisma.expense.groupBy({
        by: ['categoryId'],
        where: { ...confirmedWhere, expenseDate: { gte: yearStart, lt: yearEnd } },
        _sum: { amount: true },
        _count: { _all: true },
      }),
      this.prisma.expense.findMany({
        where: { ...confirmedWhere, expenseDate: { gte: yearStart, lt: yearEnd } },
        select: { expenseDate: true, amount: true },
      }),
    ]);
    const categories = await this.prisma.expenseCategory.findMany({ where: { id: { in: categoryTotals.map((item) => item.categoryId) } } });
    const categoryMap = new Map(categories.map((category) => [category.id, category.name]));
    const totalMonth = monthExpenses.reduce((sum, item) => sum + this.amount(item.amount), 0);
    const totalYear = yearExpenses.reduce((sum, item) => sum + this.amount(item.amount), 0);
    const today = todayExpenses.reduce((sum, item) => sum + this.amount(item.amount), 0);
    const monthly = Array.from({ length: 12 }, (_, index) => ({
      month: index + 1,
      total: monthlyRows
        .filter((item) => item.expenseDate.getMonth() === index)
        .reduce((sum, item) => sum + this.amount(item.amount), 0),
    }));
    const categoryBreakdown = categoryTotals.map((item) => ({
      categoryId: item.categoryId,
      name: categoryMap.get(item.categoryId) || 'Unknown',
      total: this.amount(item._sum.amount),
      count: item._count._all,
    })).sort((a, b) => b.total - a.total);
    const recent = await this.prisma.expense.findMany({
      where: confirmedWhere,
      orderBy: [{ expenseDate: 'desc' }, { createdAt: 'desc' }],
      take: 10,
      include: { category: true },
    });
    return {
      year: selectedYear,
      totalMonth,
      totalYear,
      today,
      entryCount: yearExpenses.length,
      highestCategory: categoryBreakdown[0] || null,
      averageMonthly: totalYear / 12,
      monthly,
      categoryBreakdown,
      recent,
    };
  }

  async monthlyReport(query: ExpenseQueryDto) {
    const now = new Date();
    const year = query.year || now.getFullYear();
    const month = query.month || now.getMonth() + 1;
    const start = new Date(year, month - 1, 1);
    const end = new Date(year, month, 1);
    const previousStart = new Date(year, month - 2, 1);
    const previousEnd = start;
    const where: any = {
      deletedAt: null,
      isConfirmed: true,
      expenseDate: { gte: start, lt: end },
    };
    if (query.categoryId) where.categoryId = query.categoryId;
    if (query.paymentMethod) where.paymentMethod = query.paymentMethod;
    const [expenses, previousTotal, previousCount] = await Promise.all([
      this.prisma.expense.findMany({ where, include: { category: true }, orderBy: { expenseDate: 'desc' } }),
      this.prisma.expense.aggregate({
        where: { deletedAt: null, isConfirmed: true, expenseDate: { gte: previousStart, lt: previousEnd }, ...(query.categoryId ? { categoryId: query.categoryId } : {}), ...(query.paymentMethod ? { paymentMethod: query.paymentMethod } : {}) },
        _sum: { amount: true },
        _count: { _all: true },
      }),
      this.prisma.expense.count({
        where: { deletedAt: null, isConfirmed: true, expenseDate: { gte: previousStart, lt: previousEnd }, ...(query.categoryId ? { categoryId: query.categoryId } : {}), ...(query.paymentMethod ? { paymentMethod: query.paymentMethod } : {}) },
      }),
    ]);
    const categoryIds = [...new Set(expenses.map((item) => item.categoryId))];
    const categories = await this.prisma.expenseCategory.findMany({ where: { id: { in: categoryIds } } });
    const total = expenses.reduce((sum, item) => sum + this.amount(item.amount), 0);
    const categoryMap = new Map(categories.map((category) => [category.id, category.name]));
    const breakdownMap = new Map<string, number>();
    for (const expense of expenses) breakdownMap.set(expense.categoryId, (breakdownMap.get(expense.categoryId) || 0) + this.amount(expense.amount));
    const categoryBreakdown = [...breakdownMap.entries()].map(([categoryId, total]) => ({ categoryId, name: categoryMap.get(categoryId) || 'Unknown', total }));
    const previous = this.amount(previousTotal._sum.amount);
    const highest = expenses.reduce((current: any, item: any) =>
      !current || this.amount(item.amount) > this.amount(current.amount) ? item : current,
    null);
    return {
      year,
      month,
      total,
      entryCount: expenses.length,
      categoryBreakdown,
      highestExpense: highest,
      averageExpense: expenses.length ? total / expenses.length : 0,
      previousMonthTotal: previous,
      previousMonthEntryCount: previousCount,
      changePercent: previous > 0 ? ((total - previous) / previous) * 100 : null,
    };
  }

  async yearlyReport(query: ExpenseQueryDto) {
    const year = query.year || new Date().getFullYear();
    const start = new Date(year, 0, 1);
    const end = new Date(year + 1, 0, 1);
    const previousStart = new Date(year - 1, 0, 1);
    const previousEnd = start;
    const where: any = { deletedAt: null, isConfirmed: true, expenseDate: { gte: start, lt: end } };
    if (query.categoryId) where.categoryId = query.categoryId;
    if (query.paymentMethod) where.paymentMethod = query.paymentMethod;
    const [expenses, previousAggregate] = await Promise.all([
      this.prisma.expense.findMany({ where, include: { category: true }, orderBy: { expenseDate: 'asc' } }),
      this.prisma.expense.aggregate({
        where: { deletedAt: null, isConfirmed: true, expenseDate: { gte: previousStart, lt: previousEnd }, ...(query.categoryId ? { categoryId: query.categoryId } : {}), ...(query.paymentMethod ? { paymentMethod: query.paymentMethod } : {}) },
        _sum: { amount: true },
      }),
    ]);
    const categoryIds = [...new Set(expenses.map((item) => item.categoryId))];
    const categoryRows = await this.prisma.expenseCategory.findMany({ where: { id: { in: categoryIds } } });
    const categoryMap = new Map(categoryRows.map((category) => [category.id, category.name]));
    const monthBreakdown = Array.from({ length: 12 }, (_, index) => ({
      month: index + 1,
      total: expenses.filter((item) => item.expenseDate.getMonth() === index).reduce((sum, item) => sum + this.amount(item.amount), 0),
    }));
    const categoryMapTotals = new Map<string, number>();
    for (const expense of expenses) categoryMapTotals.set(expense.categoryId, (categoryMapTotals.get(expense.categoryId) || 0) + this.amount(expense.amount));
    const categoryBreakdown = [...categoryMapTotals.entries()].map(([categoryId, total]) => ({ categoryId, name: categoryMap.get(categoryId) || 'Unknown', total }));
    const total = expenses.reduce((sum, item) => sum + this.amount(item.amount), 0);
    const previous = this.amount(previousAggregate._sum.amount);
    const highestMonth = monthBreakdown.reduce((current, item) => item.total > current.total ? item : current, monthBreakdown[0]);
    return {
      year,
      total,
      entryCount: expenses.length,
      monthBreakdown,
      categoryBreakdown,
      highestSpendingMonth: highestMonth,
      previousYearTotal: previous,
      changePercent: previous > 0 ? ((total - previous) / previous) * 100 : null,
    };
  }

  async exportExcel(query: ExpenseQueryDto) {
    const result = await this.findAll({ ...query, page: 1, limit: 100000 });
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Expenses');
    sheet.columns = [
      { header: 'Expense Number', key: 'number', width: 22 },
      { header: 'Date', key: 'date', width: 16 },
      { header: 'Title', key: 'title', width: 28 },
      { header: 'Category', key: 'category', width: 24 },
      { header: 'Amount', key: 'amount', width: 14 },
      { header: 'Payment Method', key: 'payment', width: 18 },
      { header: 'Status', key: 'status', width: 16 },
      { header: 'Created By', key: 'creator', width: 22 },
    ];
    for (const expense of result.data) {
      sheet.addRow({
        number: expense.expenseNumber,
        date: expense.expenseDate,
        title: expense.title,
        category: expense.category?.name,
        amount: this.amount(expense.amount),
        payment: expense.paymentMethod,
        status: expense.isConfirmed ? 'Confirmed' : 'Pending',
        creator: expense.createdBy?.employee
          ? `${expense.createdBy.employee.firstName} ${expense.createdBy.employee.lastName}`
          : expense.createdBy?.username,
      });
    }
    return (await workbook.xlsx.writeBuffer()) as unknown as Buffer;
  }

  async exportCsv(query: ExpenseQueryDto) {
    const result = await this.findAll({ ...query, page: 1, limit: 100000 });
    const escape = (value: unknown) => `"${String(value ?? '').replace(/"/g, '""')}"`;
    const rows = [
      ['Expense Number', 'Date', 'Title', 'Category', 'Amount', 'Payment Method', 'Status', 'Created By'],
      ...result.data.map((expense) => [
        expense.expenseNumber,
        expense.expenseDate.toISOString().slice(0, 10),
        expense.title,
        expense.category?.name,
        this.amount(expense.amount).toFixed(2),
        expense.paymentMethod,
        expense.isConfirmed ? 'Confirmed' : 'Pending',
        expense.createdBy?.employee
          ? `${expense.createdBy.employee.firstName} ${expense.createdBy.employee.lastName}`
          : expense.createdBy?.username,
      ]),
    ];
    return rows.map((row) => row.map(escape).join(',')).join('\n');
  }
}
