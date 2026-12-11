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
