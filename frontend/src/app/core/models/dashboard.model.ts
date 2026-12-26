export interface CustomerTypeDistribution {
  customerTypeId: string;
  name: string;
  count: number;
  percentage: number;
}

export interface RecentCustomerRegistration {
  id: string;
  fullName: string;
  customerType: string;
  createdAt: string;
}

export interface DashboardCustomerSummary {
  totalCustomers: number;
  activeCustomers: number;
  newCustomersMonth: number;
  customerTypeDistribution: CustomerTypeDistribution[];
  recentRegistrations: RecentCustomerRegistration[];
}

export interface DashboardEmployeeSummary {
  totalEmployees: number;
  activeEmployees: number;
  probationEmployees: number;
  noticeEmployees: number;
}

export interface DashboardExecutiveSummary {
  kpis: {
    totalCustomers: number;
    activeCustomers: number;
    totalProducts: number;
    activeProducts: number;
    totalOrders: number;
    todaysOrders: number;
    monthlyOrders: number;
    totalRevenue: number;
    monthlyRevenue: number;
    averageOrderValue: number;
    repeatCustomers: number;
  };
  monthlySeries: {
    period: string;
    revenue: number;
    orders: number;
    newCustomers: number;
  }[];
  channelPerformance: {
    channelName: string;
    channelCode: string;
    orders: number;
    revenue: number;
  }[];
  topProducts: {
    name: string;
    sku: string;
    units: number;
    revenue: number;
  }[];
  topStates: {
    stateName: string;
    orders: number;
    revenue: number;
  }[];
  topCities: {
    cityName: string;
    stateName: string;
    orders: number;
    revenue: number;
  }[];
}

export interface DashboardEmployeeActivity {
  id: string;
  action: string;
  actorName: string;
  createdAt: string;
}

export interface DashboardBusinessKpis {
  totalRevenue: number;
  revenueChange: number | null;
  totalOrders: number;
  orderChange: number | null;
  totalExpenses: number;
  expenseChange: number | null;
  estimatedProfit: number;
  profitReliable: boolean;
  profitExplanation: string;
  totalCustomers: number;
  activeCustomers: number;
  newCustomers: number;
  newCustomerChange: number | null;
  averageOrderValue: number;
  averageOrderValueChange: number | null;
  totalProducts: number;
  activeProducts: number;
  activeVariants: number;
}

export interface DashboardBusinessSummary {
  range: { startDate: string; endDate: string };
  kpis: DashboardBusinessKpis;
  revenueAndExpenses: { period: string; revenue: number; expenses: number }[];
}

export interface DashboardOrderSummary {
  totalOrders: number;
  pendingOrders: number;
  processingOrders: number;
  shippedOrders: number;
  deliveredOrders: number;
  cancelledOrders: number;
  recentOrders: {
    id: string;
    orderNumber: string;
    customerName: string;
    orderDate: string;
    amount: number;
    paymentStatus: string;
    status: string;
  }[];
}

export interface DashboardExpenseSummary {
  periodTotal: number;
  periodEntryCount: number;
  today: number;
  month: number;
  year: number;
  highestCategory: { categoryId: string; name: string; total: number } | null;
  categoryBreakdown: { categoryId: string; name: string; total: number }[];
  recent: {
    id: string;
    title: string;
    category: string;
    expenseDate: string;
    amount: number;
    paymentMethod: string;
  }[];
}

export interface DashboardProductSummary {
  totalProducts: number;
  activeProducts: number;
  activeVariants: number;
  bestSelling: DashboardProductPerformance[];
  topByUnits: DashboardProductPerformance[];
  topByRevenue: DashboardProductPerformance[];
}

export interface DashboardProductPerformance {
  name: string;
  variant: string;
  sku: string;
  units: number;
  revenue: number;
}

export interface DashboardRecentActivity {
  id: string;
  action: string;
  module: string;
  recordId: string | null;
  actorName: string;
  createdAt: string;
}

export interface DashboardPaymentSummary {
  totalOrderAmount: number;
  collected: number;
  outstanding: number;
  refunds: number;
  collectionProgress: number;
  fullyPaid: number;
  partiallyPaid: number;
  unpaid: number;
  overduePayments: number;
  codAwaitingRemittance: number;
  paymentMethodBreakdown: { method: string; amount: number }[];
}

export interface DashboardBusinessAlert {
  id: string;
  title: string;
  description: string;
  priority: 'High' | 'Medium' | 'Low';
  count: number;
  action: string;
  link: string;
}

export interface DashboardCustomerRetention {
  totalCustomers: number;
  newCustomers: number;
  repeatCustomers: number;
  firstTimeBuyers: number;
  returningBuyers: number;
  highValueCustomers: number;
  inactiveCustomers: number;
  inactiveRuleDays: number;
  repeatPurchasePercentage: number;
  topCustomers: { id: string; name: string; revenue: number; orderCount: number; lastOrder: string | null }[];
}

export interface DashboardTargetSummary {
  year: number;
  currentMonth: number;
  targets: { id: string; year: number; month: number; revenueTarget: number; ordersTarget: number; newCustomersTarget: number }[];
  currentAchievement: {
    revenue: { target: number; actual: number; remaining: number; percentage: number | null };
    orders: { target: number; actual: number; remaining: number; percentage: number | null };
    newCustomers: { target: number; actual: number; remaining: number; percentage: number | null };
  } | null;
}

export interface DashboardPreference {
  id?: string;
  datePreset: string;
  hiddenSections?: string[];
  sectionOrder?: string[];
}

export interface DashboardSalesGrowth {
  granularity: 'DAILY' | 'WEEKLY' | 'MONTHLY';
  revenueChange: number | null;
  orderChange: number | null;
  averageOrderValueChange: number | null;
  bestSalesDay: { period: string; revenue: number; orders: number } | null;
  series: { period: string; revenue: number; orders: number }[];
}

export interface DashboardHealthStatus {
  area: string;
  status: 'On Track' | 'Needs Attention' | 'No Data';
  reason: string;
}
