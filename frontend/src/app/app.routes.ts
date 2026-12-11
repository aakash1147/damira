import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/guards/auth.guard';
import { permissionGuard } from './core/guards/permission.guard';
import { unsavedChangesGuard } from './core/guards/unsaved-changes.guard';
import { MainLayoutComponent } from './layout/main-layout/main-layout.component';

export const routes: Routes = [
  {
    path: 'auth',
    canActivate: [guestGuard],
    children: [
      {
        path: 'login',
        loadComponent: () =>
          import('./features/auth/login/login.component').then((m) => m.LoginComponent),
      },
      {
        path: '',
        redirectTo: 'login',
        pathMatch: 'full',
      },
    ],
  },
  {
    path: '',
    component: MainLayoutComponent,
    canActivate: [authGuard],
    children: [
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./features/dashboard/dashboard/dashboard.component').then((m) => m.DashboardComponent),
      },
      {
        path: 'orders',
        canActivate: [permissionGuard],
        data: { module: 'ORDERS', action: 'VIEW' },
        loadComponent: () =>
          import('./features/orders/orders-list/orders-list.component').then(
            (m) => m.OrdersListComponent,
          ),
      },
      {
        path: 'orders/new',
        canActivate: [permissionGuard],
        data: { module: 'ORDERS', action: 'CREATE' },
        loadComponent: () =>
          import('./features/orders/order-form/order-form.component').then(
            (m) => m.OrderFormComponent,
          ),
      },
      {
        path: 'orders/:id',
        canActivate: [permissionGuard],
        data: { module: 'ORDERS', action: 'VIEW' },
        loadComponent: () =>
          import('./features/orders/order-detail/order-detail.component').then(
            (m) => m.OrderDetailComponent,
          ),
      },
      {
        path: 'crm/customers',
        canActivate: [permissionGuard],
        data: { module: 'CUSTOMERS', action: 'VIEW' },
        loadComponent: () =>
          import('./features/customers/customer-list/customer-list.component').then(
            (m) => m.CustomerListComponent,
          ),
      },
      {
        path: 'products',
        canActivate: [permissionGuard],
        data: { module: 'PRODUCTS', action: 'VIEW' },
        loadComponent: () => 
          import('./features/products/product-catalogue/product-catalogue.component').then(
            (m) => m.ProductCatalogueComponent,
          ),
      },
      {
        path: 'products/categories',
        canActivate: [permissionGuard],
        data: {
          allPermissions: [
            { module: 'PRODUCTS', action: 'VIEW' },
            { module: 'PRODUCTS', action: 'MANAGE_CATEGORIES' },
          ],
        },
        loadComponent: () =>
          import('./features/products/product-categories/product-categories.component').then(
            (m) => m.ProductCategoriesComponent,
          ),
      },
      {
        path: 'products/:id/edit',
        canActivate: [permissionGuard],
        data: { module: 'PRODUCTS', action: 'EDIT' },
        loadComponent: () =>
          import('./features/products/product-form/product-form.component').then(
            (m) => m.ProductFormComponent,
          ),
      },
      {
        path: 'products/:id',
        canActivate: [permissionGuard],
        data: { module: 'PRODUCTS', action: 'VIEW' },
        loadComponent: () =>
          import('./features/products/product-form/product-form.component').then(
            (m) => m.ProductFormComponent,
          ),
      },
      {
        path: 'inventory',
        canActivate: [permissionGuard],
        data: { module: 'INVENTORY', action: 'VIEW' },
        loadComponent: () =>
          import('./features/inventory/stock-overview/stock-overview.component').then(
            (m) => m.StockOverviewComponent,
          ),
      },
      {
        path: 'inventory/stock-entry',
        canActivate: [permissionGuard],
        canDeactivate: [unsavedChangesGuard],
        data: { module: 'INVENTORY', action: 'CREATE_ENTRY' },
        loadComponent: () =>
          import('./features/inventory/bulk-stock-entry/bulk-stock-entry.component').then(
            (m) => m.BulkStockEntryComponent,
          ),
      },
      {
        path: 'inventory/adjustment',
        canActivate: [permissionGuard],
        data: { module: 'INVENTORY', action: 'ADJUST' },
        loadComponent: () =>
          import('./features/inventory/stock-adjustment/stock-adjustment.component').then(
            (m) => m.StockAdjustmentComponent,
          ),
      },
      {
        path: 'inventory/stock-count',
        canActivate: [permissionGuard],
        canDeactivate: [unsavedChangesGuard],
        data: { module: 'INVENTORY', action: 'STOCK_COUNT' },
        loadComponent: () =>
          import('./features/inventory/physical-stock-count/physical-stock-count.component').then(
            (m) => m.PhysicalStockCountComponent,
          ),
      },
      {
        path: 'inventory/import',
        canActivate: [permissionGuard],
        data: { module: 'INVENTORY', action: 'IMPORT' },
        loadComponent: () =>
          import('./features/inventory/stock-import/stock-import.component').then(
            (m) => m.StockImportComponent,
          ),
      },
      {
        path: 'inventory/movements',
        canActivate: [permissionGuard],
        data: { module: 'INVENTORY', action: 'VIEW_MOVEMENTS' },
        loadComponent: () =>
          import('./features/inventory/stock-movements/stock-movements.component').then(
            (m) => m.StockMovementHistoryComponent,
          ),
      },
      {
        path: 'inventory/batches',
        canActivate: [permissionGuard],
        data: { module: 'INVENTORY', action: 'VIEW' },
        loadComponent: () =>
          import('./features/inventory/batch-expiry/batch-expiry.component').then(
            (m) => m.BatchExpiryComponent,
          ),
      },
      {
        path: 'inventory/reports',
        canActivate: [permissionGuard],
        data: { module: 'INVENTORY', action: 'VIEW' },
        loadComponent: () =>
          import('./features/inventory/stock-reports/stock-reports.component').then(
            (m) => m.StockReportsComponent,
          ),
      },
      {
        path: 'inventory/warehouses',
        canActivate: [permissionGuard],
        data: { module: 'INVENTORY', action: 'MANAGE_WAREHOUSES' },
        loadComponent: () =>
          import('./features/inventory/warehouses/warehouses.component').then(
            (m) => m.WarehousesComponent,
          ),
      },
      {
        path: 'crm/customers/new',
        canActivate: [permissionGuard],
        data: { module: 'CUSTOMERS', action: 'CREATE' },
        loadComponent: () =>
          import('./features/customers/customer-form/customer-form.component').then(
            (m) => m.CustomerFormComponent,
          ),
      },
      {
        path: 'crm/customers/:id/edit',
        canActivate: [permissionGuard],
        data: { module: 'CUSTOMERS', action: 'EDIT' },
        loadComponent: () =>
          import('./features/customers/customer-form/customer-form.component').then(
            (m) => m.CustomerFormComponent,
          ),
      },
      {
        path: 'crm/customers/:id',
        canActivate: [permissionGuard],
        data: { module: 'CUSTOMERS', action: 'VIEW' },
        loadComponent: () =>
          import('./features/customers/customer-detail/customer-detail.component').then(
            (m) => m.CustomerDetailComponent,
          ),
      },
      {
        path: 'crm/import',
        canActivate: [permissionGuard],
        data: { module: 'CUSTOMERS', action: 'IMPORT' },
        loadComponent: () =>
          import('./features/customer-import/customer-import/customer-import.component').then(
            (m) => m.CustomerImportComponent,
          ),
      },
      {
        path: 'company/employees',
        canActivate: [permissionGuard],
        data: { module: 'EMPLOYEES', action: 'VIEW' },
        loadComponent: () =>
          import('./features/employees/employee-list/employee-list.component').then(
            (m) => m.EmployeeListComponent,
          ),
      },
      {
        path: 'company/employees/new',
        canActivate: [permissionGuard],
        data: { module: 'EMPLOYEES', action: 'CREATE' },
        loadComponent: () =>
          import('./features/employees/employee-form/employee-form.component').then(
            (m) => m.EmployeeFormComponent,
          ),
      },
      {
        path: 'company/employees/:id/edit',
        canActivate: [permissionGuard],
        data: { module: 'EMPLOYEES', action: 'EDIT' },
        loadComponent: () =>
          import('./features/employees/employee-form/employee-form.component').then(
            (m) => m.EmployeeFormComponent,
          ),
      },
      {
        path: 'company/users',
        canActivate: [permissionGuard],
        data: { module: 'USERS', action: 'VIEW' },
        loadComponent: () =>
          import('./features/users/user-list/user-list.component').then((m) => m.UserListComponent),
      },
      {
        path: 'company/roles',
        canActivate: [permissionGuard],
        data: { module: 'ROLES', action: 'VIEW' },
        loadComponent: () =>
          import('./features/roles/role-list/role-list.component').then((m) => m.RoleListComponent),
      },
      {
        path: 'analytics/market-intelligence',
        loadComponent: () =>
          import(
            './features/market-intelligence/market-intelligence-dashboard/market-intelligence-dashboard.component'
          ).then((m) => m.MarketIntelligenceDashboardComponent),
      },
      {
        path: 'master-data/geo',
        canActivate: [permissionGuard],
        data: { module: 'MASTER_DATA', action: 'VIEW' },
        loadComponent: () =>
          import('./features/master-data/geo-master/geo-master.component').then(
            (m) => m.GeoMasterComponent,
          ),
      },
      {
        path: 'master-data/org',
        canActivate: [permissionGuard],
        data: { module: 'MASTER_DATA', action: 'VIEW' },
        loadComponent: () =>
          import('./features/master-data/org-master/org-master.component').then(
            (m) => m.OrgMasterComponent,
          ),
      },
      {
        path: 'system/audit-logs',
        canActivate: [permissionGuard],
        data: { module: 'AUDIT_LOGS', action: 'VIEW' },
        loadComponent: () =>
          import('./features/audit-logs/audit-logs/audit-logs.component').then(
            (m) => m.AuditLogsComponent,
          ),
      },
      {
        path: '',
        redirectTo: 'dashboard',
        pathMatch: 'full',
      },
    ],
  },
  {
    path: '**',
    redirectTo: 'dashboard',
  },
];
