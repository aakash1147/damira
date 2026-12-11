import { Injectable } from '@nestjs/common';
import { EmployeeStatus, OrderStatus } from '@prisma/client';
import { PrismaService } from '../database/prisma.service';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  async getExecutiveSummary() {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const sixMonthsAgo = new Date(now.getFullYear(), now.getMonth() - 5, 1);

    const [
      totalCustomers,
      activeCustomers,
      totalProducts,
      activeProducts,
      orders,
      customersLast6Months,
      orderItems,
    ] = await Promise.all([
      this.prisma.customer.count({ where: { isDeleted: false } }),
      this.prisma.customer.count({ where: { isDeleted: false, status: 'ACTIVE' } }),
      this.prisma.product.count({ where: { isArchived: false } }),
      this.prisma.product.count({ where: { isArchived: false, isActive: true } }),
      this.prisma.order.findMany({
        where: { status: { not: OrderStatus.CANCELLED } },
        select: {
          id: true,
          customerId: true,
          orderDate: true,
          status: true,
          netAmount: true,
          shippingState: { select: { name: true, code: true } },
          shippingCity: { select: { name: true } },
          deliveryAddress: {
            select: {
              state: { select: { name: true, code: true } },
              city: { select: { name: true } },
            },
          },
          channel: { select: { name: true, code: true } },
        },
      }),
      this.prisma.customer.findMany({
        where: { isDeleted: false, createdAt: { gte: sixMonthsAgo } },
        select: { createdAt: true },
      }),
      this.prisma.orderItem.findMany({
        where: {
          order: { status: { notIn: [OrderStatus.CANCELLED, OrderStatus.RETURNED] } },
        },
        select: {
          productId: true,
          productNameSnapshot: true,
          skuSnapshot: true,
          variantNameSnapshot: true,
          quantity: true,
          netPrice: true,
          variant: {
            select: {
              name: true,
              sku: true,
              product: { select: { id: true, name: true } },
            },
          },
        },
      }),
    ]);

    const recognizedOrders = orders.filter((o) => o.status !== OrderStatus.RETURNED);
    const totalOrders = orders.length;
    const todaysOrders = orders.filter((o) => o.orderDate >= todayStart).length;
    const monthlyOrders = orders.filter((o) => o.orderDate >= monthStart).length;

    const totalRevenue = recognizedOrders.reduce((s, o) => s + o.netAmount, 0);
    const monthlyRevenue = recognizedOrders
      .filter((o) => o.orderDate >= monthStart)
      .reduce((s, o) => s + o.netAmount, 0);
    const averageOrderValue = recognizedOrders.length > 0 ? Math.round(totalRevenue / recognizedOrders.length) : 0;

    const custOrderCount = new Map<string, number>();
    for (const o of recognizedOrders) {
      custOrderCount.set(o.customerId, (custOrderCount.get(o.customerId) || 0) + 1);
    }
    const repeatCustomers = Array.from(custOrderCount.values()).filter((cnt) => cnt >= 2).length;

    // Last 6 months series (Revenue, Orders, New Customers)
    const monthBuckets = new Map<string, { period: string; revenue: number; orders: number; newCustomers: number }>();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      monthBuckets.set(key, { period: key, revenue: 0, orders: 0, newCustomers: 0 });
    }
    for (const o of orders) {
      const d = new Date(o.orderDate);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const bucket = monthBuckets.get(key);
      if (bucket) {
        bucket.orders += 1;
        if (o.status !== OrderStatus.RETURNED) bucket.revenue += o.netAmount;
      }
    }
    for (const c of customersLast6Months) {
      const d = new Date(c.createdAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const bucket = monthBuckets.get(key);
      if (bucket) bucket.newCustomers += 1;
    }

    // Channel Performance
    const channelMap = new Map<string, { channelName: string; channelCode: string; orders: number; revenue: number }>();
    const stateMap = new Map<string, { stateName: string; orders: number; revenue: number }>();
    const cityMap = new Map<string, { cityName: string; stateName: string; orders: number; revenue: number }>();

    for (const o of recognizedOrders) {
      const chKey = o.channel?.code || 'OTHER';
      const ch = channelMap.get(chKey) || {
        channelName: o.channel?.name || 'Other',
        channelCode: chKey,
        orders: 0,
        revenue: 0,
      };
      ch.orders += 1;
      ch.revenue += o.netAmount;
      channelMap.set(chKey, ch);

      const sName = o.shippingState?.name || o.deliveryAddress?.state?.name || 'Unmapped';
      const st = stateMap.get(sName) || { stateName: sName, orders: 0, revenue: 0 };
      st.orders += 1;
      st.revenue += o.netAmount;
      stateMap.set(sName, st);

      const cName = o.shippingCity?.name || o.deliveryAddress?.city?.name || 'Unmapped';
      const cityKey = `${sName}::${cName}`;
      const ct = cityMap.get(cityKey) || { cityName: cName, stateName: sName, orders: 0, revenue: 0 };
      ct.orders += 1;
      ct.revenue += o.netAmount;
      cityMap.set(cityKey, ct);
    }

    // Top-selling products
    const productMap = new Map<string, { name: string; sku: string; units: number; revenue: number }>();
    for (const item of orderItems) {
      const pName = item.productNameSnapshot || item.variant?.product?.name || 'Unknown Product';
      const vName = item.variantNameSnapshot || item.variant?.name || '';
      const sku = item.skuSnapshot || item.variant?.sku || '';
      const key = sku || pName;
      const entry = productMap.get(key) || {
        name: vName ? `${pName} (${vName})` : pName,
        sku,
        units: 0,
        revenue: 0,
      };
      entry.units += item.quantity;
      entry.revenue += item.netPrice;
      productMap.set(key, entry);
    }

    return {
      kpis: {
        totalCustomers,
        activeCustomers,
        totalProducts,
        activeProducts,
        totalOrders,
        todaysOrders,
        monthlyOrders,
        totalRevenue: Math.round(totalRevenue),
        monthlyRevenue: Math.round(monthlyRevenue),
        averageOrderValue,
        repeatCustomers,
      },
      monthlySeries: Array.from(monthBuckets.values()).map((m) => ({
        ...m,
        revenue: Math.round(m.revenue),
      })),
      channelPerformance: Array.from(channelMap.values())
        .map((c) => ({ ...c, revenue: Math.round(c.revenue) }))
        .sort((a, b) => b.revenue - a.revenue),
      topProducts: Array.from(productMap.values())
        .map((p) => ({ ...p, revenue: Math.round(p.revenue) }))
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 5),
      topStates: Array.from(stateMap.values())
        .map((s) => ({ ...s, revenue: Math.round(s.revenue) }))
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 5),
      topCities: Array.from(cityMap.values())
        .map((c) => ({ ...c, revenue: Math.round(c.revenue) }))
        .sort((a, b) => b.revenue - a.revenue)
        .slice(0, 5),
    };
  }

  async getCustomerSummary() {
    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const nextMonthStart = new Date(now.getFullYear(), now.getMonth() + 1, 1);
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
            createdAt: { gte: monthStart, lt: nextMonthStart },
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
    const [totalEmployees, activeEmployees] = await Promise.all([
      this.prisma.employee.count({ where }),
      this.prisma.employee.count({
        where: { ...where, status: EmployeeStatus.ACTIVE },
      }),
    ]);

    return { totalEmployees, activeEmployees };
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
