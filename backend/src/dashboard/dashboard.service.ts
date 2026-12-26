import { Injectable } from '@nestjs/common';
import { EmployeeStatus, OrderStatus } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';
import * as ExcelJS from 'exceljs';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  private resolveRange(startDate?: string, endDate?: string) {
    const now = new Date();
    const start = startDate ? new Date(`${startDate.slice(0, 10)}T00:00:00`) : new Date(now.getFullYear(), now.getMonth(), 1);
    const end = endDate ? new Date(`${endDate.slice(0, 10)}T23:59:59.999`) : new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const duration = Math.max(1, end.getTime() - start.getTime());
    const previousEnd = new Date(start.getTime() - 1);
    const previousStart = new Date(previousEnd.getTime() - duration);
    return { start, end, previousStart, previousEnd };
  }

  private percentChange(current: number, previous: number): number | null {
    if (previous <= 0) return null;
    return Math.round(((current - previous) / previous) * 1000) / 10;
  }

  async getExecutiveSummary(startDate?: string, endDate?: string) {
    const range = this.resolveRange(startDate, endDate);
    const orderWhere = {
      status: { notIn: [OrderStatus.CANCELLED, OrderStatus.RETURNED] },
      orderDate: { gte: range.start, lte: range.end },
    };
    const previousOrderWhere = {
      status: { notIn: [OrderStatus.CANCELLED, OrderStatus.RETURNED] },
      orderDate: { gte: range.previousStart, lte: range.previousEnd },
    };
    const [
      totalCustomers,
      activeCustomers,
      newCustomers,
      totalProducts,
      activeProducts,
      activeVariants,
      orders,
      previousOrders,
      expenses,
      previousExpenses,
      previousNewCustomers,
    ] = await Promise.all([
      this.prisma.customer.count({ where: { isDeleted: false } }),
      this.prisma.customer.count({ where: { isDeleted: false, status: 'ACTIVE' } }),
      this.prisma.customer.count({ where: { isDeleted: false, createdAt: { gte: range.start, lte: range.end } } }),
      this.prisma.product.count({ where: { isArchived: false } }),
      this.prisma.product.count({ where: { isArchived: false, isActive: true } }),
      this.prisma.productVariant.count({ where: { isActive: true } }),
      this.prisma.order.findMany({
        where: orderWhere,
        select: { id: true, customerId: true, orderDate: true, status: true, netAmount: true, hasReliableCost: true, grossProfit: true },
      }),
      this.prisma.order.findMany({
        where: previousOrderWhere,
        select: { id: true, netAmount: true, hasReliableCost: true, grossProfit: true },
      }),
      this.prisma.expense.aggregate({
        where: { deletedAt: null, isConfirmed: true, expenseDate: { gte: range.start, lte: range.end } },
        _sum: { amount: true },
        _count: { _all: true },
      }),
      this.prisma.expense.aggregate({
        where: { deletedAt: null, isConfirmed: true, expenseDate: { gte: range.previousStart, lte: range.previousEnd } },
        _sum: { amount: true },
        _count: { _all: true },
      }),
      this.prisma.customer.count({
        where: { isDeleted: false, createdAt: { gte: range.previousStart, lte: range.previousEnd } },
      }),
    ]);

    const totalRevenue = orders.reduce((sum, order) => sum + Number(order.netAmount || 0), 0);
    const previousRevenue = previousOrders.reduce((sum, order) => sum + Number(order.netAmount || 0), 0);
    const totalExpenses = Number(expenses._sum.amount || 0);
    const previousExpenseTotal = Number(previousExpenses._sum.amount || 0);
    const reliableProfitOrders = orders.filter((order) => order.hasReliableCost);
    const estimatedProfit = reliableProfitOrders.reduce((sum, order) => sum + Number(order.grossProfit || 0), 0);
    const reliableProfit = reliableProfitOrders.length === orders.length && orders.length > 0;
    const averageOrderValue = orders.length ? totalRevenue / orders.length : 0;
    const previousAverage = previousOrders.length
      ? previousOrders.reduce((sum, order) => sum + Number(order.netAmount || 0), 0) / previousOrders.length
      : 0;

    const monthBuckets = new Map<string, { period: string; revenue: number; expenses: number }>();
    const bucketCursor = new Date(range.start.getFullYear(), range.start.getMonth(), 1);
    const bucketEnd = new Date(range.end.getFullYear(), range.end.getMonth(), 1);
    while (bucketCursor <= bucketEnd) {
      const key = `${bucketCursor.getFullYear()}-${String(bucketCursor.getMonth() + 1).padStart(2, '0')}`;
      monthBuckets.set(key, { period: key, revenue: 0, expenses: 0 });
      bucketCursor.setMonth(bucketCursor.getMonth() + 1);
    }
    for (const order of orders) {
      const date = new Date(order.orderDate);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      const bucket = monthBuckets.get(key);
      if (bucket) bucket.revenue += Number(order.netAmount || 0);
    }
    const expenseRows = await this.prisma.expense.findMany({
      where: { deletedAt: null, isConfirmed: true, expenseDate: { gte: range.start, lte: range.end } },
      select: { expenseDate: true, amount: true },
    });
    for (const expense of expenseRows) {
      const date = new Date(expense.expenseDate);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
      const bucket = monthBuckets.get(key);
      if (bucket) bucket.expenses += Number(expense.amount);
    }

    return {
      range: { startDate: range.start, endDate: range.end },
      kpis: {
        totalRevenue: Math.round(totalRevenue),
        previousRevenue: Math.round(previousRevenue),
        revenueChange: this.percentChange(totalRevenue, previousRevenue),
        totalOrders: orders.length,
        previousOrders: previousOrders.length,
        orderChange: this.percentChange(orders.length, previousOrders.length),
        totalExpenses: Math.round(totalExpenses),
        previousExpenses: Math.round(previousExpenseTotal),
        expenseChange: this.percentChange(totalExpenses, previousExpenseTotal),
        estimatedProfit: Math.round(estimatedProfit),
        profitReliable: reliableProfit,
        profitExplanation: reliableProfit
          ? 'Estimated from persisted gross profit for orders with reliable configured costs.'
          : 'Estimated/partial profit: some selected orders do not have reliable cost data.',
        totalCustomers,
        activeCustomers,
        newCustomers,
        previousNewCustomers,
        newCustomerChange: this.percentChange(newCustomers, previousNewCustomers),
        averageOrderValue: Math.round(averageOrderValue),
        previousAverageOrderValue: Math.round(previousAverage),
        averageOrderValueChange: this.percentChange(averageOrderValue, previousAverage),
        totalProducts,
        activeProducts,
        activeVariants,
      },
      revenueAndExpenses: Array.from(monthBuckets.values()).map((item) => ({
        ...item,
        revenue: Math.round(item.revenue),
        expenses: Math.round(item.expenses),
      })),
    };
  }

  async getOrderSummary(startDate?: string, endDate?: string) {
    const range = this.resolveRange(startDate, endDate);
    const dateWhere = { orderDate: { gte: range.start, lte: range.end } };
    const [
      totalOrders,
      pendingOrders,
      processingOrders,
      shippedOrders,
      deliveredOrders,
      cancelledOrders,
      recentOrders,
    ] = await Promise.all([
      this.prisma.order.count({ where: dateWhere }),
      this.prisma.order.count({ where: { ...dateWhere, status: { in: [OrderStatus.NEW, OrderStatus.PENDING_CONFIRMATION, OrderStatus.CONFIRMED] } } }),
      this.prisma.order.count({ where: { ...dateWhere, status: { in: [OrderStatus.PROCESSING, OrderStatus.PACKED] } } }),
      this.prisma.order.count({ where: { ...dateWhere, status: { in: [OrderStatus.DISPATCHED, OrderStatus.SHIPPED] } } }),
      this.prisma.order.count({ where: { ...dateWhere, status: { in: [OrderStatus.DELIVERED, OrderStatus.PARTIALLY_DELIVERED] } } }),
      this.prisma.order.count({ where: { ...dateWhere, status: OrderStatus.CANCELLED } }),
      this.prisma.order.findMany({
        where: dateWhere,
        orderBy: { orderDate: 'desc' },
        take: 5,
        select: {
          id: true,
          orderNumber: true,
          orderDate: true,
          netAmount: true,
          paymentStatus: true,
          status: true,
          customer: { select: { firstName: true, lastName: true, companyName: true } },
        },
      }),
    ]);
    return {
      totalOrders,
      pendingOrders,
      processingOrders,
      shippedOrders,
      deliveredOrders,
      cancelledOrders,
      recentOrders: recentOrders.map((order) => ({
        id: order.id,
        orderNumber: order.orderNumber,
        customerName: order.customer.companyName || `${order.customer.firstName} ${order.customer.lastName}`.trim(),
        orderDate: order.orderDate,
        amount: Number(order.netAmount),
        paymentStatus: order.paymentStatus,
        status: order.status,
      })),
    };
  }

  async getExpenseSummary(startDate?: string, endDate?: string) {
    const range = this.resolveRange(startDate, endDate);
    const confirmedWhere = {
      deletedAt: null,
      isConfirmed: true,
    };
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const todayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 23, 59, 59, 999);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const yearStart = new Date(now.getFullYear(), 0, 1);
    const [period, today, month, year, categories, recent] = await Promise.all([
      this.prisma.expense.aggregate({
        where: { ...confirmedWhere, expenseDate: { gte: range.start, lte: range.end } },
        _sum: { amount: true },
        _count: { _all: true },
      }),
      this.prisma.expense.aggregate({
        where: { ...confirmedWhere, expenseDate: { gte: todayStart, lte: todayEnd } },
        _sum: { amount: true },
      }),
      this.prisma.expense.aggregate({
        where: { ...confirmedWhere, expenseDate: { gte: monthStart } },
        _sum: { amount: true },
      }),
      this.prisma.expense.aggregate({
        where: { ...confirmedWhere, expenseDate: { gte: yearStart } },
        _sum: { amount: true },
      }),
      this.prisma.expense.groupBy({
        by: ['categoryId'],
        where: { ...confirmedWhere, expenseDate: { gte: range.start, lte: range.end } },
        _sum: { amount: true },
      }),
      this.prisma.expense.findMany({
        where: confirmedWhere,
        orderBy: [{ expenseDate: 'desc' }, { createdAt: 'desc' }],
        take: 5,
        select: {
          id: true,
          title: true,
          expenseDate: true,
          amount: true,
          paymentMethod: true,
          category: { select: { name: true } },
        },
      }),
    ]);
    const categoryIds = categories.map((item) => item.categoryId);
    const categoryRows = await this.prisma.expenseCategory.findMany({
      where: { id: { in: categoryIds } },
      select: { id: true, name: true },
    });
    const categoryNames = new Map(categoryRows.map((item) => [item.id, item.name]));
    const breakdown = categories
      .map((item) => ({
        categoryId: item.categoryId,
        name: categoryNames.get(item.categoryId) || 'Unknown',
        total: Number(item._sum.amount || 0),
      }))
      .sort((a, b) => b.total - a.total);
    return {
      periodTotal: Number(period._sum.amount || 0),
      periodEntryCount: period._count._all,
      today: Number(today._sum.amount || 0),
      month: Number(month._sum.amount || 0),
      year: Number(year._sum.amount || 0),
      highestCategory: breakdown[0] || null,
      categoryBreakdown: breakdown,
      recent: recent.map((item) => ({
        id: item.id,
        title: item.title,
        category: item.category.name,
        expenseDate: item.expenseDate,
        amount: Number(item.amount),
        paymentMethod: item.paymentMethod,
      })),
    };
  }

  async getProductSummary(startDate?: string, endDate?: string) {
    const range = this.resolveRange(startDate, endDate);
    const [totalProducts, activeProducts, activeVariants, itemGroups] = await Promise.all([
      this.prisma.product.count({ where: { isArchived: false } }),
      this.prisma.product.count({ where: { isArchived: false, isActive: true } }),
      this.prisma.productVariant.count({ where: { isActive: true } }),
      this.prisma.orderItem.groupBy({
        by: ['variantId', 'productNameSnapshot', 'variantNameSnapshot', 'skuSnapshot'],
        where: {
          order: {
            status: { notIn: [OrderStatus.CANCELLED, OrderStatus.RETURNED] },
            orderDate: { gte: range.start, lte: range.end },
          },
        },
        _sum: { quantity: true, netPrice: true },
      }),
    ]);
    const variants = await this.prisma.productVariant.findMany({
      where: { id: { in: itemGroups.map((item) => item.variantId) } },
      select: { id: true, sku: true, name: true, product: { select: { name: true } } },
    });
    const variantById = new Map(variants.map((variant) => [variant.id, variant]));
    const performance = itemGroups.map((item) => {
      const variant = variantById.get(item.variantId);
      return {
        name: item.productNameSnapshot || variant?.product.name || 'Unknown Product',
        variant: item.variantNameSnapshot || variant?.name || '',
        sku: item.skuSnapshot || variant?.sku || '',
        units: Number(item._sum.quantity || 0),
        revenue: Number(item._sum.netPrice || 0),
      };
    });
    const topByUnits = performance.slice().sort((a, b) => b.units - a.units).slice(0, 5);
    const topByRevenue = performance.slice().sort((a, b) => b.revenue - a.revenue).slice(0, 5);
    return {
      totalProducts,
      activeProducts,
      activeVariants,
      bestSelling: topByUnits,
      topByUnits,
      topByRevenue,
    };
  }

  async getPaymentSummary(startDate?: string, endDate?: string) {
    const range = this.resolveRange(startDate, endDate);
    const qualifyingWhere = {
      status: { notIn: [OrderStatus.CANCELLED, OrderStatus.RETURNED] },
      orderDate: { gte: range.start, lte: range.end },
    };
    const orders = await this.prisma.order.findMany({
      where: qualifyingWhere,
      select: { id: true, netAmount: true, dueDate: true },
    });
    const orderIds = orders.map((order) => order.id);
    const [paymentRows, refundRows, codAwaiting] = await Promise.all([
      this.prisma.orderPayment.groupBy({
        by: ['orderId', 'paymentMethod'],
        where: {
          orderId: { in: orderIds },
          OR: [{ isCod: false }, { isRemitted: true }],
        },
        _sum: { amount: true },
      }),
      this.prisma.orderRefund.groupBy({
        by: ['orderId'],
        where: { orderId: { in: orderIds } },
        _sum: { amount: true },
      }),
      this.prisma.orderPayment.aggregate({
        where: { orderId: { in: orderIds }, isCod: true, isRemitted: false },
        _sum: { amount: true },
      }),
    ]);
    const totalOrderAmount = orders.reduce((sum, order) => sum + Number(order.netAmount || 0), 0);
    const paymentsByOrder = new Map<string, number>();
    for (const row of paymentRows) {
      paymentsByOrder.set(
        row.orderId,
        (paymentsByOrder.get(row.orderId) || 0) + Number(row._sum.amount || 0),
      );
    }
    const refundsByOrder = new Map(refundRows.map((row) => [row.orderId, Number(row._sum.amount || 0)]));
    const now = new Date();
    let fullyPaid = 0;
    let partiallyPaid = 0;
    let unpaid = 0;
    let overdue = 0;
    let outstanding = 0;
    let collected = 0;
    const methodMap = new Map<string, number>();
    for (const row of paymentRows) {
      methodMap.set(row.paymentMethod, (methodMap.get(row.paymentMethod) || 0) + Number(row._sum.amount || 0));
    }
    for (const order of orders) {
      const orderAmount = Number(order.netAmount || 0);
      const refundAmount = refundsByOrder.get(order.id) || 0;
      const adjustedAmount = Math.max(0, orderAmount - refundAmount);
      const netCollected = Math.max(0, (paymentsByOrder.get(order.id) || 0) - refundAmount);
      const balance = Math.max(0, adjustedAmount - netCollected);
      collected += netCollected;
      outstanding += balance;
      if (balance === 0) fullyPaid += 1;
      else if (netCollected > 0) partiallyPaid += 1;
      else unpaid += 1;
      if (balance > 0 && order.dueDate && new Date(order.dueDate) < now) overdue += 1;
    }
    const recordedRefunds = refundRows.reduce((sum, row) => sum + Number(row._sum.amount || 0), 0);
    const codAwaitingAmount = Number(codAwaiting._sum.amount || 0);
    const progress = totalOrderAmount > 0 ? Math.min(100, Math.round((collected / totalOrderAmount) * 1000) / 10) : 0;
    return {
      totalOrderAmount: Math.round(totalOrderAmount),
      collected: Math.round(collected),
      outstanding: Math.round(outstanding),
      refunds: Math.round(recordedRefunds),
      collectionProgress: progress,
      fullyPaid,
      partiallyPaid,
      unpaid,
      overduePayments: overdue,
      codAwaitingRemittance: Math.round(codAwaitingAmount),
      paymentMethodBreakdown: Array.from(methodMap.entries())
        .map(([method, amount]) => ({ method, amount: Math.round(amount) }))
        .sort((a, b) => b.amount - a.amount),
    };
  }

  async getBusinessAlerts(startDate?: string, endDate?: string, permissions?: string[]) {
    const range = this.resolveRange(startDate, endDate);
    const now = new Date();
    const soon = new Date(now);
    soon.setDate(soon.getDate() + 7);
    const [
      pendingConfirmation,
      stuckProcessing,
      awaitingDispatch,
      incompletePayments,
      overduePayments,
      partiallyPaid,
      codAwaiting,
      overdueRecurring,
      dueSoonRecurring,
      pendingRecurringEntries,
      categoryRows,
    ] = await Promise.all([
      this.prisma.order.count({ where: { status: OrderStatus.PENDING_CONFIRMATION } }),
      this.prisma.order.count({ where: { status: { in: [OrderStatus.PROCESSING, OrderStatus.PACKED] }, updatedAt: { lt: new Date(now.getTime() - 3 * 24 * 60 * 60 * 1000) } } }),
      this.prisma.order.count({ where: { status: { in: [OrderStatus.CONFIRMED, OrderStatus.PROCESSING, OrderStatus.PACKED] } } }),
      this.prisma.order.count({ where: { status: { not: OrderStatus.CANCELLED }, paymentStatus: { in: ['UNPAID', 'PARTIALLY_PAID'] } } }),
      this.prisma.order.count({ where: { dueDate: { lt: now }, status: { not: OrderStatus.CANCELLED }, paymentStatus: { in: ['UNPAID', 'PARTIALLY_PAID'] } } }),
      this.prisma.order.count({ where: { paymentStatus: 'PARTIALLY_PAID', status: { not: OrderStatus.CANCELLED } } }),
      this.prisma.orderPayment.aggregate({
        where: { isCod: true, isRemitted: false },
        _sum: { amount: true },
      }),
      this.prisma.recurringExpense.count({ where: { isActive: true, nextDueDate: { lt: now } } }),
      this.prisma.recurringExpense.count({ where: { isActive: true, nextDueDate: { gte: now, lte: soon } } }),
      this.prisma.expense.count({ where: { deletedAt: null, isConfirmed: false, recurringExpenseId: { not: null } } }),
      this.prisma.expense.groupBy({
        by: ['categoryId'],
        where: { deletedAt: null, isConfirmed: true, expenseDate: { gte: range.start, lte: range.end } },
        _sum: { amount: true },
      }),
    ]);
    const alerts: any[] = [];
    const add = (id: string, title: string, description: string, priority: 'High' | 'Medium' | 'Low', count: number, action: string, link: string) => {
      if (count > 0) alerts.push({ id, title, description, priority, count, action, link });
    };
    add('pending-confirmation', 'Orders pending confirmation', 'Orders need confirmation before fulfillment.', 'High', pendingConfirmation, 'Review orders', '/orders');
    add('stuck-processing', 'Orders stuck in processing', 'Processing or packed orders have not changed for more than 3 days.', 'High', stuckProcessing, 'Review fulfillment', '/orders');
    add('awaiting-dispatch', 'Orders awaiting dispatch', 'Confirmed, processing, or packed orders have not been dispatched.', 'Medium', awaitingDispatch, 'Open order queue', '/orders');
    add('incomplete-payments', 'Orders with incomplete payment', 'Orders are unpaid or partially paid.', 'High', incompletePayments, 'Review payments', '/orders');
    add('overdue-payments', 'Overdue customer payments', 'Orders have passed their due date and remain unpaid.', 'High', overduePayments, 'Review overdue orders', '/orders');
    add('cod-remittance', 'COD awaiting remittance', 'Recorded COD payments have not been remitted.', 'Medium', Number(codAwaiting._sum.amount || 0) > 0 ? 1 : 0, 'Reconcile COD', '/orders');
    add('overdue-recurring', 'Overdue recurring expenses', 'Recurring templates are past their due date.', 'High', overdueRecurring, 'Review recurring expenses', '/expenses');
    add('due-soon-recurring', 'Recurring expenses due soon', 'Recurring expenses are due within the next 7 days.', 'Low', dueSoonRecurring, 'Review schedule', '/expenses');
    add('pending-recurring-confirmation', 'Pending recurring confirmations', 'Generated recurring expenses are waiting for payment confirmation.', 'Medium', pendingRecurringEntries, 'Confirm expenses', '/expenses');

    if (categoryRows.length) {
      categoryRows.sort((a, b) => Number(b._sum.amount || 0) - Number(a._sum.amount || 0));
      const categoryIds = categoryRows.slice(0, 3).map((row) => row.categoryId);
      if (categoryIds.length) {
        const currentDuration = range.end.getTime() - range.start.getTime();
        const previousStart = new Date(range.start.getTime() - currentDuration);
        const previousEnd = new Date(range.start.getTime() - 1);
        const previousCategoryRows = await this.prisma.expense.groupBy({
          by: ['categoryId'],
          where: { deletedAt: null, isConfirmed: true, expenseDate: { gte: previousStart, lte: previousEnd }, categoryId: { in: categoryIds } },
          _sum: { amount: true },
        });
        const previousMap = new Map(previousCategoryRows.map((row) => [row.categoryId, Number(row._sum.amount || 0)]));
        const highCategory = categoryRows.find((row) => {
          const current = Number(row._sum.amount || 0);
          const previous = previousMap.get(row.categoryId);
          return previous && previous > 0 && current >= previous * 1.5;
        });
        if (highCategory) add('high-category-spend', 'Unusually high category spending', 'A category is at least 50% above the previous equivalent period.', 'Medium', 1, 'Review expense report', '/expenses');
      }
    }
    const visibleAlerts = permissions
      ? alerts.filter((alert) =>
        alert.id.startsWith('overdue-recurring') ||
        alert.id.startsWith('due-soon-recurring') ||
        alert.id.startsWith('pending-recurring') ||
        alert.id.startsWith('high-category')
          ? permissions.includes('EXPENSES:VIEW')
          : permissions.includes('ORDERS:VIEW'),
      )
      : alerts;
    return visibleAlerts.sort((a, b) => {
      const rank = { High: 0, Medium: 1, Low: 2 };
      return rank[a.priority] - rank[b.priority];
    });
  }

  async getCustomerRetention(startDate?: string, endDate?: string) {
    const range = this.resolveRange(startDate, endDate);
    const [customers, orders] = await Promise.all([
      this.prisma.customer.findMany({
        where: { isDeleted: false },
        select: { id: true, firstName: true, lastName: true, companyName: true, createdAt: true, customerType: { select: { name: true } } },
      }),
      this.prisma.order.findMany({
        where: { status: { notIn: [OrderStatus.CANCELLED, OrderStatus.RETURNED] } },
        select: { customerId: true, orderDate: true, netAmount: true },
      }),
    ]);
    const now = new Date();
    const inactiveCutoff = new Date(now);
    inactiveCutoff.setDate(inactiveCutoff.getDate() - 90);
    const history = new Map<string, { count: number; revenue: number; lastOrder: Date | null }>();
    for (const order of orders) {
      const entry = history.get(order.customerId) || { count: 0, revenue: 0, lastOrder: null };
      entry.count += 1;
      entry.revenue += Number(order.netAmount || 0);
      const date = new Date(order.orderDate);
      if (!entry.lastOrder || date > entry.lastOrder) entry.lastOrder = date;
      history.set(order.customerId, entry);
    }
    const enriched = customers.map((customer) => ({
      id: customer.id,
      name: customer.companyName || `${customer.firstName} ${customer.lastName}`.trim(),
      customerType: customer.customerType.name,
      createdAt: customer.createdAt,
      ...(history.get(customer.id) || { count: 0, revenue: 0, lastOrder: null }),
    }));
    const repeatCustomers = enriched.filter((customer) => customer.count >= 2);
    const firstTimeBuyers = enriched.filter((customer) => customer.count === 1);
    const inactiveCustomers = enriched.filter((customer) => !customer.lastOrder || customer.lastOrder < inactiveCutoff);
    const revenues = repeatCustomers.map((customer) => customer.revenue).sort((a, b) => b - a);
    const highValueThreshold = revenues.length ? revenues[Math.floor(revenues.length * 0.2)] : 0;
    const highValueCustomers = enriched.filter((customer) => customer.revenue > 0 && customer.revenue >= highValueThreshold);
    const topCustomers = [...enriched].sort((a, b) => b.revenue - a.revenue).slice(0, 5);
    const newCustomers = enriched.filter((customer) => customer.createdAt >= range.start && customer.createdAt <= range.end).length;
    const repeatRate = enriched.filter((customer) => customer.count > 0).length
      ? (repeatCustomers.length / enriched.filter((customer) => customer.count > 0).length) * 100
      : 0;
    return {
      totalCustomers: customers.length,
      newCustomers,
      repeatCustomers: repeatCustomers.length,
      firstTimeBuyers: firstTimeBuyers.length,
      returningBuyers: repeatCustomers.length,
      highValueCustomers: highValueCustomers.length,
      inactiveCustomers: inactiveCustomers.length,
      inactiveRuleDays: 90,
      repeatPurchasePercentage: Math.round(repeatRate * 10) / 10,
      topCustomers: topCustomers.map((customer) => ({
        id: customer.id,
        name: customer.name,
        revenue: Math.round(customer.revenue),
        orderCount: customer.count,
        lastOrder: customer.lastOrder,
      })),
    };
  }

  async getTargets(year?: number) {
    const selectedYear = year || new Date().getFullYear();
    const targets = await this.prisma.businessTarget.findMany({
      where: { year: selectedYear },
      orderBy: [{ month: 'asc' }],
    });
    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const endOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999);
    const [revenue, orders, newCustomers] = await Promise.all([
      this.prisma.order.aggregate({
        where: { status: { notIn: [OrderStatus.CANCELLED, OrderStatus.RETURNED] }, orderDate: { gte: startOfMonth, lte: endOfMonth } },
        _sum: { netAmount: true },
        _count: { _all: true },
      }),
      this.prisma.order.count({ where: { status: { notIn: [OrderStatus.CANCELLED, OrderStatus.RETURNED] }, orderDate: { gte: startOfMonth, lte: endOfMonth } } }),
      this.prisma.customer.count({ where: { isDeleted: false, createdAt: { gte: startOfMonth, lte: endOfMonth } } }),
    ]);
    const current = targets.find((target) => target.year === now.getFullYear() && target.month === now.getMonth() + 1);
    const actualRevenue = Number(revenue._sum.netAmount || 0);
    const currentAchievement = current ? {
      revenue: { target: Number(current.revenueTarget), actual: actualRevenue, remaining: Math.max(0, Number(current.revenueTarget) - actualRevenue), percentage: Number(current.revenueTarget) > 0 ? Math.round(actualRevenue / Number(current.revenueTarget) * 1000) / 10 : null },
      orders: { target: current.ordersTarget, actual: orders, remaining: Math.max(0, current.ordersTarget - orders), percentage: current.ordersTarget > 0 ? Math.round(orders / current.ordersTarget * 1000) / 10 : null },
      newCustomers: { target: current.newCustomersTarget, actual: newCustomers, remaining: Math.max(0, current.newCustomersTarget - newCustomers), percentage: current.newCustomersTarget > 0 ? Math.round(newCustomers / current.newCustomersTarget * 1000) / 10 : null },
    } : null;
    return {
      year: selectedYear,
      targets: targets.map((target) => ({
        id: target.id,
        year: target.year,
        month: target.month,
        revenueTarget: Number(target.revenueTarget),
        ordersTarget: target.ordersTarget,
        newCustomersTarget: target.newCustomersTarget,
      })),
      currentMonth: now.getMonth() + 1,
      currentAchievement,
    };
  }

  async upsertTarget(dto: any, userId: string) {
    return this.prisma.businessTarget.upsert({
      where: { year_month: { year: dto.year, month: dto.month } },
      update: {
        revenueTarget: dto.revenueTarget,
        ordersTarget: dto.ordersTarget,
        newCustomersTarget: dto.newCustomersTarget,
      },
      create: {
        year: dto.year,
        month: dto.month,
        revenueTarget: dto.revenueTarget,
        ordersTarget: dto.ordersTarget,
        newCustomersTarget: dto.newCustomersTarget,
        createdById: userId,
      },
    });
  }

  async getPreference(userId: string) {
    return this.prisma.dashboardPreference.findUnique({ where: { userId } });
  }

  async updatePreference(userId: string, dto: any) {
    return this.prisma.dashboardPreference.upsert({
      where: { userId },
      update: {
        ...(dto.datePreset !== undefined ? { datePreset: dto.datePreset } : {}),
        ...(dto.hiddenSections !== undefined ? { hiddenSections: dto.hiddenSections } : {}),
        ...(dto.sectionOrder !== undefined ? { sectionOrder: dto.sectionOrder } : {}),
      },
      create: {
        userId,
        datePreset: dto.datePreset || 'THIS_MONTH',
        hiddenSections: dto.hiddenSections || [],
        sectionOrder: dto.sectionOrder || [],
      },
    });
  }

  async getSalesGrowth(startDate?: string, endDate?: string, granularity = 'MONTHLY') {
    const range = this.resolveRange(startDate, endDate);
    const [currentOrders, previousOrders] = await Promise.all([
      this.prisma.order.findMany({
        where: { status: { notIn: [OrderStatus.CANCELLED, OrderStatus.RETURNED] }, orderDate: { gte: range.start, lte: range.end } },
        select: { orderDate: true, netAmount: true },
      }),
      this.prisma.order.findMany({
        where: { status: { notIn: [OrderStatus.CANCELLED, OrderStatus.RETURNED] }, orderDate: { gte: range.previousStart, lte: range.previousEnd } },
        select: { orderDate: true, netAmount: true },
      }),
    ]);
    const normalized = granularity.toUpperCase();
    const buckets = new Map<string, { period: string; revenue: number; orders: number }>();
    const keyFor = (date: Date) => {
      if (normalized === 'DAILY') return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      if (normalized === 'WEEKLY') {
        const first = new Date(date.getFullYear(), 0, 1);
        const week = Math.ceil((((date.getTime() - first.getTime()) / 86400000) + first.getDay() + 1) / 7);
        return `${date.getFullYear()}-W${String(week).padStart(2, '0')}`;
      }
      return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    };
    for (const order of currentOrders) {
      const key = keyFor(new Date(order.orderDate));
      const bucket = buckets.get(key) || { period: key, revenue: 0, orders: 0 };
      bucket.revenue += Number(order.netAmount || 0);
      bucket.orders += 1;
      buckets.set(key, bucket);
    }
    const revenue = currentOrders.reduce((sum, order) => sum + Number(order.netAmount || 0), 0);
    const previousRevenue = previousOrders.reduce((sum, order) => sum + Number(order.netAmount || 0), 0);
    const currentAov = currentOrders.length ? revenue / currentOrders.length : 0;
    const previousAov = previousOrders.length ? previousRevenue / previousOrders.length : 0;
    const series = Array.from(buckets.values()).sort((a, b) => a.period.localeCompare(b.period))
      .map((item) => ({ ...item, revenue: Math.round(item.revenue) }));
    return {
      granularity: normalized,
      revenueChange: this.percentChange(revenue, previousRevenue),
      orderChange: this.percentChange(currentOrders.length, previousOrders.length),
      averageOrderValueChange: this.percentChange(currentAov, previousAov),
      bestSalesDay: series.length
        ? series.slice().sort((a, b) => b.revenue - a.revenue)[0]
        : null,
      series,
    };
  }

  async getBusinessHealth(startDate?: string, endDate?: string) {
    const executive = await this.getExecutiveSummary(startDate, endDate);
    const payments = await this.getPaymentSummary(startDate, endDate);
    const alerts = await this.getBusinessAlerts(startDate, endDate);
    const stuckCount = alerts.find((alert) => alert.id === 'stuck-processing')?.count || 0;
    const incompleteCount = payments.partiallyPaid + payments.unpaid;
    return [
      {
        area: 'Sales Performance',
        status: executive.kpis.revenueChange === null ? 'No Data' : executive.kpis.revenueChange >= 0 ? 'On Track' : 'Needs Attention',
        reason: executive.kpis.revenueChange === null
          ? 'There is no previous-period revenue comparison.'
          : `Revenue is ${executive.kpis.revenueChange}% versus the previous equivalent period.`,
      },
      {
        area: 'Payment Collection',
        status: payments.collectionProgress === 0 && payments.totalOrderAmount === 0 ? 'No Data' : payments.collectionProgress >= 75 ? 'On Track' : 'Needs Attention',
        reason: `Collection progress is ${payments.collectionProgress}% with ${payments.overduePayments} overdue payments.`,
      },
      {
        area: 'Customer Growth',
        status: executive.kpis.newCustomerChange === null ? 'No Data' : executive.kpis.newCustomerChange >= 0 ? 'On Track' : 'Needs Attention',
        reason: executive.kpis.newCustomerChange === null
          ? 'There is no previous-period customer comparison.'
          : `New customers changed by ${executive.kpis.newCustomerChange}%.`,
      },
      {
        area: 'Expense Movement',
        status: executive.kpis.expenseChange === null ? 'No Data' : executive.kpis.expenseChange <= 20 ? 'On Track' : 'Needs Attention',
        reason: executive.kpis.expenseChange === null
          ? 'There is no previous-period expense comparison.'
          : `Confirmed expenses changed by ${executive.kpis.expenseChange}%.`,
      },
      {
        area: 'Order Processing',
        status: stuckCount === 0 && incompleteCount === 0 ? 'On Track' : 'Needs Attention',
        reason: `${stuckCount} stuck-processing alerts and ${incompleteCount} incomplete-payment orders.`,
      },
    ];
  }

  async exportExcel(startDate?: string, endDate?: string) {
    const [executive, payments, orders, customers, products, expenses, targets] = await Promise.all([
      this.getExecutiveSummary(startDate, endDate),
      this.getPaymentSummary(startDate, endDate),
      this.getOrderSummary(startDate, endDate),
      this.getCustomerSummary(startDate, endDate),
      this.getProductSummary(startDate, endDate),
      this.getExpenseSummary(startDate, endDate),
      this.getTargets(new Date().getFullYear()),
    ]);
    const workbook = new ExcelJS.Workbook();
    const kpiSheet = workbook.addWorksheet('KPI Summary');
    kpiSheet.columns = [{ header: 'Metric', key: 'metric', width: 28 }, { header: 'Value', key: 'value', width: 24 }];
    kpiSheet.addRows([
      { metric: 'Selected Period Start', value: executive.range.startDate },
      { metric: 'Selected Period End', value: executive.range.endDate },
      { metric: 'Revenue', value: executive.kpis.totalRevenue },
      { metric: 'Orders', value: executive.kpis.totalOrders },
      { metric: 'Confirmed Expenses', value: executive.kpis.totalExpenses },
      { metric: 'Estimated Profit', value: executive.kpis.estimatedProfit },
      { metric: 'Collected', value: payments.collected },
      { metric: 'Outstanding', value: payments.outstanding },
      { metric: 'Active Customers', value: customers.activeCustomers },
      { metric: 'Active Products', value: products.activeProducts },
    ]);
    const orderSheet = workbook.addWorksheet('Orders');
    orderSheet.columns = [{ header: 'Order', key: 'order', width: 18 }, { header: 'Customer', key: 'customer', width: 24 }, { header: 'Amount', key: 'amount', width: 16 }, { header: 'Payment', key: 'payment', width: 18 }, { header: 'Status', key: 'status', width: 18 }];
    orders.recentOrders.forEach((order) => orderSheet.addRow({ order: order.orderNumber, customer: order.customerName, amount: order.amount, payment: order.paymentStatus, status: order.status }));
    const expenseSheet = workbook.addWorksheet('Expenses');
    expenseSheet.columns = [{ header: 'Title', key: 'title', width: 28 }, { header: 'Category', key: 'category', width: 24 }, { header: 'Amount', key: 'amount', width: 16 }];
    expenses.recent.forEach((expense) => expenseSheet.addRow({ title: expense.title, category: expense.category, amount: expense.amount }));
    const targetSheet = workbook.addWorksheet('Targets');
    targetSheet.columns = [{ header: 'Month', key: 'month', width: 12 }, { header: 'Revenue', key: 'revenue', width: 16 }, { header: 'Orders', key: 'orders', width: 12 }, { header: 'New Customers', key: 'customers', width: 16 }];
    targets.targets.forEach((target) => targetSheet.addRow({ month: target.month, revenue: target.revenueTarget, orders: target.ordersTarget, customers: target.newCustomersTarget }));
    const productSheet = workbook.addWorksheet('Product Performance');
    productSheet.columns = [
      { header: 'Ranking', key: 'ranking', width: 16 },
      { header: 'Product', key: 'product', width: 28 },
      { header: 'Variant', key: 'variant', width: 22 },
      { header: 'SKU', key: 'sku', width: 18 },
      { header: 'Units', key: 'units', width: 12 },
      { header: 'Revenue', key: 'revenue', width: 16 },
    ];
    const addProductRows = (ranking: string, rows: typeof products.topByRevenue) => rows.forEach((product) => productSheet.addRow({
      ranking,
      product: product.name,
      variant: product.variant,
      sku: product.sku,
      units: product.units,
      revenue: product.revenue,
    }));
    addProductRows('Top by revenue', products.topByRevenue);
    addProductRows('Top by units', products.topByUnits);
    return (await workbook.xlsx.writeBuffer()) as unknown as Buffer;
  }

  async exportPdf(startDate?: string, endDate?: string) {
    const PDFDocument = require('pdfkit');
    const [executive, payments, orders, customers, expenses, products] = await Promise.all([
      this.getExecutiveSummary(startDate, endDate),
      this.getPaymentSummary(startDate, endDate),
      this.getOrderSummary(startDate, endDate),
      this.getCustomerSummary(startDate, endDate),
      this.getExpenseSummary(startDate, endDate),
      this.getProductSummary(startDate, endDate),
    ]);
    const chunks: Buffer[] = [];
    const document = new PDFDocument({ margin: 40 });
    document.on('data', (chunk: Buffer) => chunks.push(chunk));
    const completion = new Promise<Buffer>((resolve, reject) => {
      document.on('end', () => resolve(Buffer.concat(chunks)));
      document.on('error', reject);
    });
    document.fontSize(18).text('DAMIRA by Gupta - Business Dashboard Summary');
    document.moveDown();
    document.fontSize(11).text(`Period: ${new Date(executive.range.startDate).toLocaleDateString()} to ${new Date(executive.range.endDate).toLocaleDateString()}`);
    document.moveDown();
    document.fontSize(12).text(`Revenue: INR ${executive.kpis.totalRevenue}`);
    document.text(`Orders: ${executive.kpis.totalOrders}`);
    document.text(`Confirmed expenses: INR ${executive.kpis.totalExpenses}`);
    document.text(`Estimated profit: INR ${executive.kpis.estimatedProfit}`);
    document.text(`Collected: INR ${payments.collected}`);
    document.text(`Outstanding: INR ${payments.outstanding}`);
    document.text(`Collection progress: ${payments.collectionProgress}%`);
    document.moveDown();
    document.text(`Active customers: ${customers.activeCustomers}`);
    document.text(`New customers: ${customers.newCustomersMonth}`);
    document.text(`Recent orders: ${orders.recentOrders.length}`);
    document.text(`Highest expense category: ${expenses.highestCategory?.name || 'None'}`);
    document.moveDown();
    document.fontSize(12).text('Top products by revenue');
    products.topByRevenue.forEach((product) => {
      document.fontSize(10).text(`${product.name}${product.variant ? ` (${product.variant})` : ''}: INR ${Math.round(product.revenue)} | ${product.units} units`);
    });
    document.moveDown();
    document.text(executive.kpis.profitExplanation);
    document.end();
    return completion;
  }

  async getRecentActivities() {
    const activities = await this.prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: {
        id: true,
        action: true,
        module: true,
        recordId: true,
        createdAt: true,
        user: { select: { employee: { select: { firstName: true, lastName: true } } } },
      },
    });
    return activities.map((activity) => ({
      id: activity.id,
      action: activity.action,
      module: activity.module,
      recordId: activity.recordId,
      actorName: activity.user?.employee
        ? `${activity.user.employee.firstName} ${activity.user.employee.lastName}`
        : 'System',
      createdAt: activity.createdAt,
    }));
  }

  async getCustomerSummary(startDate?: string, endDate?: string) {
    const range = this.resolveRange(startDate, endDate);
    const monthStart = range.start;
    const periodEnd = range.end;
    const activeCustomerWhere = { isDeleted: false };

    const [totalCustomers, activeCustomers, newCustomersMonth, types, customersByType, recentRegistrations] =
      await Promise.all([
        this.prisma.customer.count({ where: activeCustomerWhere }),
        this.prisma.customer.count({
          where: { ...activeCustomerWhere, status: 'ACTIVE' },
        }),
        this.prisma.customer.count({
          where: {
            ...activeCustomerWhere,
            createdAt: { gte: monthStart, lte: periodEnd },
          },
        }),
        this.prisma.customerType.findMany({
          select: { id: true, name: true },
          orderBy: { name: 'asc' },
        }),
        this.prisma.customer.groupBy({
          by: ['customerTypeId'],
          where: activeCustomerWhere,
          _count: { _all: true },
        }),
        this.prisma.customer.findMany({
          where: activeCustomerWhere,
          orderBy: { createdAt: 'desc' },
          take: 5,
          select: {
            id: true,
            firstName: true,
            lastName: true,
            createdAt: true,
            customerType: { select: { name: true } },
          },
        }),
      ]);

    const countsByType = new Map(
      customersByType.map((entry) => [entry.customerTypeId, entry._count._all]),
    );

    return {
      totalCustomers,
      activeCustomers,
      newCustomersMonth,
      customerTypeDistribution: types.map((type) => {
        const count = countsByType.get(type.id) || 0;
        return {
          customerTypeId: type.id,
          name: type.name,
          count,
          percentage: totalCustomers > 0 ? Math.round((count / totalCustomers) * 1000) / 10 : 0,
        };
      }),
      recentRegistrations: recentRegistrations.map((customer) => ({
        id: customer.id,
        fullName: `${customer.firstName} ${customer.lastName}`,
        customerType: customer.customerType.name,
        createdAt: customer.createdAt,
      })),
    };
  }

  async getEmployeeSummary() {
    const where = { isDeleted: false };
    const [totalEmployees, activeEmployees, probationEmployees, noticeEmployees] = await Promise.all([
      this.prisma.employee.count({ where }),
      this.prisma.employee.count({
        where: { ...where, status: EmployeeStatus.ACTIVE },
      }),
      this.prisma.employee.count({
        where: { ...where, status: EmployeeStatus.PROBATION },
      }),
      this.prisma.employee.count({
        where: { ...where, status: EmployeeStatus.NOTICE_PERIOD },
      }),
    ]);

    return { totalEmployees, activeEmployees, probationEmployees, noticeEmployees };
  }

  async getRecentEmployeeActivities() {
    const activities = await this.prisma.auditLog.findMany({
      where: { module: 'EMPLOYEES' },
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: {
        id: true,
        action: true,
        createdAt: true,
        user: {
          select: {
            employee: { select: { firstName: true, lastName: true } },
          },
        },
      },
    });

    return activities.map((activity) => ({
      id: activity.id,
      action: activity.action,
      actorName: activity.user?.employee
        ? `${activity.user.employee.firstName} ${activity.user.employee.lastName}`
        : 'System',
      createdAt: activity.createdAt,
    }));
  }
}
