import { DashboardService } from './dashboard.service';

describe('DashboardService', () => {
  const prisma = {
    customer: {
      count: jest.fn(),
      groupBy: jest.fn(),
      findMany: jest.fn(),
    },
    customerType: { findMany: jest.fn() },
    employee: { count: jest.fn() },
    auditLog: { findMany: jest.fn() },
    order: { findMany: jest.fn() },
    orderPayment: { groupBy: jest.fn(), aggregate: jest.fn() },
    orderRefund: { groupBy: jest.fn() },
    product: { count: jest.fn() },
    productVariant: { count: jest.fn(), findMany: jest.fn() },
    orderItem: { groupBy: jest.fn() },
  };
  let service: DashboardService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new DashboardService(prisma as never);
  });

  it('returns live customer counts, type aggregation, and recent registrations', async () => {
    const createdAt = new Date('2026-11-10T00:00:00.000Z');
    prisma.customer.count
      .mockResolvedValueOnce(4)
      .mockResolvedValueOnce(3)
      .mockResolvedValueOnce(2);
    prisma.customerType.findMany.mockResolvedValue([
      { id: 'type-a', name: 'Retailer' },
      { id: 'type-b', name: 'Wholesale' },
    ]);
    prisma.customer.groupBy.mockResolvedValue([
      { customerTypeId: 'type-a', _count: { _all: 3 } },
      { customerTypeId: 'type-b', _count: { _all: 1 } },
    ]);
    prisma.customer.findMany.mockResolvedValue([
      {
        id: 'customer-1',
        firstName: 'Ada',
        lastName: 'Lovelace',
        createdAt,
        customerType: { name: 'Retailer' },
      },
    ]);

    const result = await service.getCustomerSummary();

    expect(result).toEqual({
      totalCustomers: 4,
      activeCustomers: 3,
      newCustomersMonth: 2,
      customerTypeDistribution: [
        { customerTypeId: 'type-a', name: 'Retailer', count: 3, percentage: 75 },
        { customerTypeId: 'type-b', name: 'Wholesale', count: 1, percentage: 25 },
      ],
      recentRegistrations: [
        {
          id: 'customer-1',
          fullName: 'Ada Lovelace',
          customerType: 'Retailer',
          createdAt,
        },
      ],
    });
    expect(prisma.customer.groupBy).toHaveBeenCalledWith(
      expect.objectContaining({ by: ['customerTypeId'], where: { isDeleted: false } }),
    );
    expect(prisma.customer.count).toHaveBeenNthCalledWith(
      3,
      expect.objectContaining({
        where: expect.objectContaining({
          isDeleted: false,
          createdAt: expect.objectContaining({ gte: expect.any(Date), lte: expect.any(Date) }),
        }),
      }),
    );
  });

  it('counts non-deleted employees and active employees separately', async () => {
    prisma.employee.count
      .mockResolvedValueOnce(5)
      .mockResolvedValueOnce(4)
      .mockResolvedValueOnce(1)
      .mockResolvedValueOnce(2);
    await expect(service.getEmployeeSummary()).resolves.toEqual({
      totalEmployees: 5,
      activeEmployees: 4,
      probationEmployees: 1,
      noticeEmployees: 2,
    });
    expect(prisma.employee.count).toHaveBeenNthCalledWith(1, { where: { isDeleted: false } });
    expect(prisma.employee.count).toHaveBeenNthCalledWith(2, {
      where: { isDeleted: false, status: 'ACTIVE' },
    });
  });

  it('returns recent employee audit events without audit payloads or customer data', async () => {
    const createdAt = new Date('2026-11-10T00:00:00.000Z');
    prisma.auditLog.findMany.mockResolvedValue([
      {
        id: 'event-1',
        action: 'UPDATE',
        createdAt,
        user: { employee: { firstName: 'Ada', lastName: 'Lovelace' } },
      },
      { id: 'event-2', action: 'CREATE', createdAt, user: null },
    ]);

    await expect(service.getRecentEmployeeActivities()).resolves.toEqual([
      { id: 'event-1', action: 'UPDATE', actorName: 'Ada Lovelace', createdAt },
      { id: 'event-2', action: 'CREATE', actorName: 'System', createdAt },
    ]);
    expect(prisma.auditLog.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { module: 'EMPLOYEES' },
        take: 10,
        select: expect.not.objectContaining({ oldValues: true, newValues: true }),
      }),
    );
  });

  it('calculates collection from remitted payments and refunds for selected non-cancelled orders', async () => {
    const overdueDate = new Date('2026-10-01T00:00:00.000Z');
    prisma.order.findMany.mockResolvedValue([
      { id: 'paid', netAmount: 100, dueDate: overdueDate },
      { id: 'partial', netAmount: 100, dueDate: overdueDate },
      { id: 'unpaid', netAmount: 50, dueDate: overdueDate },
    ]);
    prisma.orderPayment.groupBy.mockResolvedValue([
      { orderId: 'paid', paymentMethod: 'CASH', _sum: { amount: 100 } },
      { orderId: 'partial', paymentMethod: 'BANK_TRANSFER', _sum: { amount: 30 } },
    ]);
    prisma.orderRefund.groupBy.mockResolvedValue([
      { orderId: 'paid', _sum: { amount: 20 } },
    ]);
    prisma.orderPayment.aggregate.mockResolvedValue({ _sum: { amount: 40 } });

    const result = await service.getPaymentSummary('2026-11-01', '2026-11-30');

    expect(result).toEqual({
      totalOrderAmount: 250,
      collected: 110,
      outstanding: 120,
      refunds: 20,
      collectionProgress: 44,
      fullyPaid: 1,
      partiallyPaid: 1,
      unpaid: 1,
      overduePayments: 2,
      codAwaitingRemittance: 40,
      paymentMethodBreakdown: [
        { method: 'CASH', amount: 100 },
        { method: 'BANK_TRANSFER', amount: 30 },
      ],
    });
    expect(prisma.order.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        status: { notIn: ['CANCELLED', 'RETURNED'] },
      }),
    }));
    expect(prisma.orderPayment.groupBy).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({
        OR: [{ isCod: false }, { isRemitted: true }],
      }),
    }));
  });

  it('returns separately ranked product revenue and unit leaders from aggregated order-item snapshots', async () => {
    prisma.product.count.mockResolvedValueOnce(12).mockResolvedValueOnce(9);
    prisma.productVariant.count.mockResolvedValue(18);
    prisma.orderItem.groupBy.mockResolvedValue([
      {
        variantId: 'variant-a',
        productNameSnapshot: 'Product A',
        variantNameSnapshot: 'Large',
        skuSnapshot: 'A-L',
        _sum: { quantity: 4, netPrice: 200 },
      },
      {
        variantId: 'variant-b',
        productNameSnapshot: 'Product B',
        variantNameSnapshot: 'Small',
        skuSnapshot: 'B-S',
        _sum: { quantity: 10, netPrice: 100 },
      },
    ]);
    prisma.productVariant.findMany.mockResolvedValue([]);

    const result = await service.getProductSummary('2026-11-01', '2026-11-30');

    expect(result.bestSelling.map((product) => product.name)).toEqual(['Product B', 'Product A']);
    expect(result.topByUnits).toEqual(result.bestSelling);
    expect(result.topByRevenue.map((product) => product.name)).toEqual(['Product A', 'Product B']);
    expect(prisma.orderItem.groupBy).toHaveBeenCalledWith(expect.objectContaining({
      by: ['variantId', 'productNameSnapshot', 'variantNameSnapshot', 'skuSnapshot'],
      where: expect.objectContaining({
        order: expect.objectContaining({ status: { notIn: ['CANCELLED', 'RETURNED'] } }),
      }),
    }));
  });
});
