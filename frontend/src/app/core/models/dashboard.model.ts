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

export interface DashboardEmployeeActivity {
  id: string;
  action: string;
  actorName: string;
  createdAt: string;
}
