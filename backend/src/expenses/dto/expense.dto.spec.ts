import 'reflect-metadata';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import { CreateExpenseDto, CreateExpenseCategoryDto, CreateRecurringExpenseDto } from './expense.dto';

describe('Expense DTO validation', () => {
  it('accepts a valid expense', async () => {
    const dto = plainToInstance(CreateExpenseDto, {
      title: 'Internet bill',
      categoryId: 'category-id',
      amount: 1200,
      expenseDate: '2026-12-14',
      paymentMethod: 'UPI',
    });
    expect(await validate(dto)).toHaveLength(0);
  });

  it('rejects a zero or negative expense amount', async () => {
    const dto = plainToInstance(CreateExpenseDto, {
      title: 'Invalid expense',
      categoryId: 'category-id',
      amount: 0,
      expenseDate: '2026-12-14',
      paymentMethod: 'CASH',
    });
    expect(await validate(dto)).not.toHaveLength(0);
  });

  it('accepts a valid category and recurring template', async () => {
    const category = plainToInstance(CreateExpenseCategoryDto, { name: 'Rent & Utilities' });
    const recurring = plainToInstance(CreateRecurringExpenseDto, {
      title: 'Shop rent',
      categoryId: 'category-id',
      amount: 10000,
      paymentMethod: 'BANK_TRANSFER',
      frequency: 'MONTHLY',
      startDate: '2026-12-14',
    });
    expect(await validate(category)).toHaveLength(0);
    expect(await validate(recurring)).toHaveLength(0);
  });
});
import 'reflect-metadata';
