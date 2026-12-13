# DAMIRA by Gupta - Current Project Feature Document

> Purpose: Baseline feature and implementation guide for future DAMIRA work. This document describes the code currently present in the workspace; it is not a proposal or a list of future features.
>
> Last verified: 2026-12-14

## 1. Project Summary

DAMIRA by Gupta is an internal enterprise business management application. It combines employee and account administration, customer CRM, product catalogue management, commercial order processing, market-intelligence analytics, master data, dashboard reporting, and audit trails.

The application is a modular monolith:

- Frontend: Angular 18 standalone application
- Backend: NestJS 10 REST API
- Database: MySQL 8
- ORM: Prisma 6
- Deployment: Docker Compose with MySQL, NestJS, and Nginx
- Authentication: JWT access and refresh tokens
- Authorization: granular role-based module/action permissions

Public registration is not implemented. Employees and accounts are created by authorized internal users.

## 2. Technology Stack

### 2.1 Frontend

- Angular 18 standalone components
- TypeScript
- Angular Material
- Angular Router and lazy-loaded feature components
- Reactive Forms
- Angular Signals and RxJS
- SCSS and custom DAMIRA visual styles
- JWT bearer interceptor
- Single-refresh retry for 401 responses
- Authentication and permission route guards
- `*hasPermission` structural directive
- Browser `localStorage` for access token, refresh token, and current-user profile

### 2.2 Backend

- Node.js and NestJS 10
- Prisma ORM
- MySQL 8
- Passport JWT
- Argon2 password hashing
- `class-validator` and `class-transformer`
- Swagger/OpenAPI
- Helmet and CORS
- NestJS throttling
- ExcelJS and CSV parsing/export
- Multer file uploads
- Interactive Prisma transactions

### 2.3 Infrastructure

- Docker Compose
- Multi-stage backend and frontend builds
- Nginx frontend delivery
- Persistent MySQL Docker volume
- MySQL health check

## 3. Application Layout

```text
damira/
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma
│   │   ├── migrations/
│   │   └── seed.ts
│   ├── scripts/
│   └── src/
│       ├── auth/
│       ├── users/
│       ├── employees/
│       ├── roles/
│       ├── customers/
│       ├── customer-import/
│       ├── master-data/
│       ├── audit-logs/
│       ├── dashboard/
│       ├── products/
│       ├── orders/
│       ├── order-import/
│       └── market-intelligence/
├── frontend/src/app/
│   ├── core/
│   ├── features/
│   └── layout/
└── documentation/
```

## 4. Runtime Architecture

```text
Angular Standalone UI
  -> JWT HTTP interceptor
  -> NestJS REST API under /api/v1
  -> ThrottlerGuard
  -> JwtAuthGuard
  -> PermissionsGuard
  -> Controller
  -> ValidationPipe
  -> Domain Service
  -> Prisma
  -> MySQL
```

Backend cross-cutting behavior:

- API prefix: `/api/v1`
- Swagger UI: `/api/docs`
- Strict whitelisted DTO validation
- Unknown properties rejected
- Helmet security headers
- Configurable CORS origin
- Global request throttling
- Logging and response transformation
- Audit logging for domain mutations
- Soft deletion where implemented

Successful API responses are wrapped:

```json
{
  "success": true,
  "statusCode": 200,
  "data": {},
  "timestamp": "2026-12-14T00:00:00.000Z"
}
```

Paginated data uses `data` plus `meta` containing `total`, `page`, `limit`, and `totalPages`. Errors use `success`, `statusCode`, `message`, `errors`, `timestamp`, and `path`.

## 5. Authentication and Security

### 5.1 Login

- `POST /api/v1/auth/login`
- Username/password authentication
- Argon2 password verification
- Inactive, locked, deleted, and invalid accounts cannot authenticate
- Five failed attempts trigger a 15-minute lockout
- Successful login resets failed attempts and records login metadata
- Login performs no public registration

### 5.2 Tokens

- Access token lifetime: 15 minutes
- Refresh token lifetime: 7 days
- Refresh tokens are SHA-256 hashed before database storage
- Refresh records include device information, IP address, expiry, and revoked state
- Refresh rotates the token pair and revokes the old refresh token
- Logout revokes the supplied refresh token
- A 401 response triggers one silent refresh attempt and retries the original request
- Access and refresh tokens are stored in browser `localStorage`

### 5.3 Passwords

- Employee onboarding generates a temporary password
- Accounts can require a password change
- Authenticated users can change passwords
- Administrators can reset user passwords
- Password reset token fields and expiry are persisted

### 5.4 Authorization

- Global JWT authentication guard
- `@Public()` for intentionally public routes
- `@RequirePermissions('MODULE:ACTION')` route decorators
- Permissions guard compares requested permissions with the union of assigned roles
- Super Admin bypasses normal permission checks
- Frontend navigation, routes, and UI actions are permission-aware

## 6. Roles and Permissions

Seeded roles:

- Super Administrator
- Administrator
- Operations Manager
- Sales / Operations Staff

Seeded modules and actions:

| Module | Actions |
|---|---|
| `CUSTOMERS` | `VIEW`, `CREATE`, `EDIT`, `DELETE`, `IMPORT`, `EXPORT` |
| `EMPLOYEES` | `VIEW`, `CREATE`, `EDIT`, `DELETE` |
| `USERS` | `VIEW`, `MANAGE` |
| `ROLES` | `VIEW`, `MANAGE` |
| `MASTER_DATA` | `VIEW`, `MANAGE` |
| `AUDIT_LOGS` | `VIEW` |
| `ANALYTICS` | `VIEW_GEO`, `VIEW_FINANCIAL`, `VIEW_CUSTOMERS`, `VIEW_PRODUCTS`, `EXPORT` |
| `PRODUCTS` | `VIEW`, `CREATE`, `EDIT`, `DELETE`, `MANAGE_CATEGORIES`, `VIEW_PRICING`, `MANAGE_PRICING`, `EXPORT` |
| `ORDERS` | `VIEW`, `CREATE`, `EDIT`, `UPDATE_STATUS`, `CANCEL`, `PROCESS_RETURN`, `RECORD_PAYMENT`, `EXPORT` |
| `EXPENSES` | `VIEW`, `CREATE`, `EDIT`, `DELETE`, `MANAGE_CATEGORIES`, `MANAGE_RECURRING`, `EXPORT` |
| `REPORTS` | `VIEW`, `MANAGE_TARGETS` |
| `REPORTS` | `VIEW` |
| `SETTINGS` | `MANAGE` |

## 7. Main Frontend Routes

- `/auth/login`
- `/dashboard`
- `/analytics/market-intelligence`
- `/expenses`
- `/crm/customers`
- `/crm/customers/new`
- `/crm/customers/:id`
- `/crm/customers/:id/edit`
- `/crm/import`
- `/orders`
- `/orders/new`
- `/orders/import`
- `/orders/:id`
- `/products`
- `/products/categories`
- `/products/:id`
- `/products/:id/edit`
- `/company/employees`
- `/company/employees/new`
- `/company/employees/:id/edit`
- `/company/users`
- `/company/roles`
- `/master-data/geo`
- `/master-data/org`
- `/system/audit-logs`

## 8. Implemented Features

### 8.1 Executive and Operational Dashboard

The dashboard provides database-backed summaries:

- Date-range presets and custom date ranges
- Dashboard personalization and saved section visibility/date preset
- Payment collection, COD remittance, overdue, and method breakdown
- Smart order, payment, expense, recurring, and category-spending alerts
- Customer retention, repeat purchase, inactive, high-value, and top-customer insights
- Monthly revenue, order, and new-customer targets
- Sales growth, business health, PDF summary export, and Excel summary export
- Revenue, order, confirmed expense, estimated reliable profit, customer growth, and average-order-value KPIs
- Previous-equivalent-period comparison indicators
- Monthly revenue-versus-expense chart
- Order status counts and recent orders
- Confirmed expense totals and latest expense records
- Customer totals, new customers, types, and recent registrations
- Active product, SKU, and top-selling variant summaries
- Employee status totals and recent employee audit events
- Recent cross-module business activity
- Permission-aware quick actions for orders, customers, products, and expenses

The dashboard does not duplicate stock or Market Intelligence features. Profit is marked as partial or estimated unless all selected qualifying orders have reliable configured cost data.

Each dashboard section loads independently and has loading, permission, and error states.

### 8.2 Employee Management

Employee records include employee code, name, email, mobile numbers, gender, date of birth, joining date, department, designation, reporting-manager hierarchy, status, profile image, notes, and deletion state.

Supported statuses:

- `ACTIVE`
- `PROBATION`
- `NOTICE_PERIOD`
- `RESIGNED`
- `TERMINATED`
- `SUSPENDED`

Creating an employee provisions a linked user account, generates a unique username and temporary password, and supports initial role assignment.

Operations include list, detail, create, edit, status update, and soft deletion.

### 8.3 User Account Administration

User records include employee linkage, username, email, password hash, status, last login, login IP, failed login count, lockout time, password-change requirement, password reset fields, roles, refresh tokens, and deletion state.

Supported statuses:

- `ACTIVE`
- `INACTIVE`
- `LOCKED`
- `PENDING_ACTIVATION`

Administrators can list/view accounts, change status, reset passwords, and assign or replace roles.

### 8.4 Role and Permission Administration

- List built-in and custom roles
- View all seeded permissions
- Create custom roles
- Update role-to-permission mappings
- Assign multiple roles to users
- Expose effective permissions to the frontend

### 8.5 Customer CRM

Customer profiles support individuals and commercial buyer types including retail, wholesale, distributor, corporate, institutional, and export clients.

Customer fields include:

- Customer code
- Name or company name
- Email and alternate/mobile contacts
- Customer type
- GSTIN and PAN
- Gender and date of birth
- Lead/source and internal notes
- Active, inactive, blocked, or archived state

The customer list supports text search, type/status filters, sorting, pagination, CSV export, and Excel export.

Indian validation includes 10-digit mobile numbers, PIN codes, GSTIN format, PAN format, and email format.

### 8.6 Multiple Customer Addresses

Each customer can maintain multiple addresses:

- Address label and address type
- Contact person and mobile
- Address lines and landmark
- Country, state, city, district, and PIN code
- Default billing and default shipping flags
- Active/deleted state

Operations include add, edit, delete, set default billing, and set default shipping. Default changes use transactions to clear previous defaults before selecting the new address.

### 8.7 Customer Bulk Import

The customer import wizard accepts `.xlsx` and `.csv` files:

1. Download template
2. Upload file
3. Preview rows and validation errors
4. Select duplicate strategy
5. Confirm import
6. Review success/failure summary
7. Download row-level error reports
8. Review import history

Duplicate strategies:

- `SKIP`
- `UPDATE`
- `IMPORT_NEW`

Import batches track pending, processing, completed, partially failed, and failed states.

### 8.8 Master Data

Geographic master data:

- Countries
- States with GST codes
- Cities linked to states

Organization master data:

- Departments
- Designations

Customer classification master data:

- Customer types
- Address types

The seed includes the India geographic catalog and GST state codes.

### 8.9 Audit Logs

Audit records store the acting user, action, module, record ID, old/new JSON values, IP address, user-agent, and timestamp.

The audit UI supports module/action filtering and detail display of before/after JSON values.

### 8.10 Product Catalogue

Products support:

- Category and hierarchy
- Product name, SKU, code, and slug
- Brand and product type
- HSN code
- Descriptions and images
- Ingredients and food type
- Storage and shelf-life information
- Country of origin and manufacturer
- FSSAI, packer, allergen, nutritional, and dietary information
- Direct and component cost fields
- Active and archived states

Product categories support parent/child hierarchy, codes, descriptions, images, sort order, active state, and product counts.

Variants/SKUs support:

- Name, SKU, and barcode
- Net quantity and unit
- Weight
- MRP and selling/wholesale prices
- Minimum bulk quantity
- Tax rate and tax-inclusive flag
- Discount
- Cost, manufacturing, packaging, label, and other costs
- Flexible product attributes
- Active state
- Sales-channel listings

Additional capabilities:

- Product and variant summary
- Search/filter/pagination
- Attribute definitions
- Variant create/update/activation
- Effective-dated price tiers
- Pricing by MRP, standard, wholesale, distributor, bulk, channel, or cost
- Pricing by quantity, channel, and customer
- Product duplication
- Product archive
- CSV and Excel export

### 8.11 Order Management System

Orders support existing-customer checkout and inline customer creation, billing and shipping address snapshots, order line snapshots, external order IDs, order types, channels, sales employee, notes, and due dates.

Order types include retail, wholesale, wholesale bulk, bulk, corporate, sample, replacement, marketplace, website, and manual.

Order statuses include:

- `DRAFT`
- `NEW`
- `PENDING_CONFIRMATION`
- `CONFIRMED`
- `PROCESSING`
- `PACKED`
- `DISPATCHED`
- `SHIPPED`
- `PARTIALLY_DELIVERED`
- `DELIVERED`
- `CANCELLED`
- `RETURN_REQUESTED`
- `PARTIALLY_RETURNED`
- `RETURNED`
- `PARTIALLY_REFUNDED`
- `REFUNDED`

Payment statuses:

- `UNPAID`
- `PARTIALLY_PAID`
- `PAID`
- `PARTIALLY_REFUNDED`
- `REFUNDED`

Payment methods:

- `CASH`
- `UPI`
- `BANK_TRANSFER`
- `CARD`
- `COD`
- `PAYMENT_GATEWAY`
- `CREDIT`
- `OTHER`

Order workflows and records include:

- Create order
- Update status with audit history
- Record payments and COD/remittance details
- Record refunds as separate ledgers
- Generate/retrieve immutable commercial invoices
- Record returns
- Track shipping and tracking information
- Export orders to CSV or Excel
- View customer order history
- Calculate gross, discount, tax, shipping, packaging, cost, refund, net, paid, due, profit, margin, and units

Historical address snapshots and geography IDs are preserved for analytics and invoices even if customer addresses later change.

### 8.12 Order Bulk Import

The order import module accepts `.xlsx` and `.csv` uploads and provides template download, preview, row validation, duplicate handling, confirmation, history, and downloadable error reports.

Import batches track status and row-level errors. Import confirmation supports customer/SKU/order validation and creates order records under transactional processing.

### 8.13 Market Intelligence

Market intelligence uses immutable order shipping geography, falling back to the order delivery address snapshot when historical geography fields are absent.

Available views and exports:

- Geographic overview and KPIs
- India state choropleth
- State performance and state detail
- City performance and city detail
- PIN-code/locality performance
- Customer-versus-order analysis
- Revenue and profit waterfall analysis
- Product demand and SKU velocity
- Sales-channel performance
- Growth trends
- Market-opportunity recommendations
- Dynamic filter metadata
- Multi-tab Excel export
- CSV export

Analytics filters include date range, state, city, PIN code, country, customer type, product, sales channel, and order status.

KPI rules:

- Cancelled orders are excluded from sales/order KPIs
- Net revenue uses persisted order net amounts
- Units dispatched counts relevant shipped/delivered states only
- Repeat customers require qualifying delivered or shipped orders
- Profit is reported only when the order has a reliable configured cost
- Customer geography in reports uses the order snapshot, not the customer's current address

### 8.14 Expense Manager

The Expense Manager records operational business expenses independently from order revenue and inventory:

- Compact expense entry for title, category, amount, date, payment method, notes, and optional receipt
- Past and future dates
- JPG, PNG, WebP, and PDF receipt uploads
- Paginated expense history with title/category/payment/date/month/year filters
- Soft deletion with confirmation and audit history
- Pending/confirmed state for recurring entries
- Confirm as paid with an actual date and payment method
- Category creation, editing, activation, and deactivation
- Default categories seeded for rent, marketing, software/AI, equipment, packaging, materials, transportation, salaries, office, professional services, maintenance, and miscellaneous expenses
- Recurring daily, weekly, monthly, quarterly, and yearly templates
- Due and overdue recurring entry generation with duplicate protection
- Monthly and yearly reports, category breakdowns, month-on-month and year-on-year comparisons
- Excel and CSV exports

Recurring entries are never automatically marked paid. They are created as pending expenses and require explicit confirmation.

## 9. Core Database Entities

### Identity and RBAC

- `Department`
- `Designation`
- `Employee`
- `User`
- `Role`
- `Permission`
- `UserRole`
- `RolePermission`
- `RefreshToken`

### Geography and CRM

- `Country`
- `State`
- `City`
- `CustomerType`
- `AddressType`
- `Customer`
- `CustomerAddress`
- `CustomerImport`
- `CustomerImportError`

### Products

- `ProductCategory`
- `Product`
- `ProductVariant`
- `ProductAttribute`
- `ProductVariantAttributeValue`
- `ProductVariantPrice`
- `ProductChannelListing`
- `ProductMedia`
- `SalesChannel`

### Orders

- `Order`
- `OrderItem`
- `OrderPayment`
- `OrderStatusHistory`
- `OrderReturn`
- `OrderRefund`
- `OrderInvoice`
- `OrderImport`
- `OrderImportError`

### Audit

- `AuditLog`

### Expense Management

- `ExpenseCategory`
- `Expense`
- `RecurringExpense`

### Dashboard Planning

- `BusinessTarget`
- `DashboardPreference`

Database conventions:

- UUID primary keys
- MySQL InnoDB and foreign-key constraints
- Unique codes/SKUs/order/import identifiers
- Indexed foreign keys and filters
- Soft deletion for customers, addresses, employees, users, and products where modeled
- JSON snapshots for customer address history and immutable invoice fields

There is no implemented warehouse, stock, inventory, batch, or stock-count module in the current Prisma schema or NestJS application module.

## 10. Backend API Catalog

All routes use `/api/v1`.

### Authentication

- `POST /auth/login`
- `POST /auth/refresh-token`
- `POST /auth/logout`
- `POST /auth/change-password`
- `GET /auth/me`

### Dashboard

- `GET /dashboard/executive`
- `GET /dashboard/customers`
- `GET /dashboard/employees`
- `GET /dashboard/employee-activities`
- `GET /dashboard/orders`
- `GET /dashboard/expenses`
- `GET /dashboard/products`
- `GET /dashboard/activities`
- `GET /dashboard/payments`
- `GET /dashboard/alerts`
- `GET /dashboard/customer-retention`
- `GET /dashboard/targets`
- `POST /dashboard/targets`
- `GET /dashboard/preferences`
- `PUT /dashboard/preferences`
- `GET /dashboard/sales-growth`
- `GET /dashboard/business-health`
- `GET /dashboard/export/excel`
- `GET /dashboard/export/pdf`

### Employees

- `GET /employees`
- `GET /employees/:id`
- `POST /employees`
- `PUT /employees/:id`
- `PATCH /employees/:id/status`
- `DELETE /employees/:id`

### Users

- `GET /users`
- `GET /users/:id`
- `PATCH /users/:id/status`
- `POST /users/:id/reset-password`
- `POST /users/:id/roles`

### Roles

- `GET /roles`
- `GET /roles/permissions`
- `GET /roles/:id`
- `POST /roles`
- `PUT /roles/:id/permissions`

### Customers

- `GET /customers`
- `GET /customers/export/excel`
- `GET /customers/export/csv`
- `GET /customers/:id`
- `POST /customers`
- `PUT /customers/:id`
- `DELETE /customers/:id`
- `POST /customers/:id/addresses`
- `PUT /customers/:id/addresses/:addressId`
- `PATCH /customers/:id/addresses/:addressId/default-billing`
- `PATCH /customers/:id/addresses/:addressId/default-shipping`
- `DELETE /customers/:id/addresses/:addressId`

### Customer Import

- `GET /customer-import/template`
- `POST /customer-import/preview`
- `POST /customer-import/confirm`
- `GET /customer-import/history`
- `GET /customer-import/:id/error-report`

### Master Data

- `GET/POST /master-data/countries`
- `GET/POST /master-data/states`
- `GET/POST /master-data/cities`
- `GET/POST /master-data/customer-types`
- `GET/POST /master-data/address-types`
- `GET/POST /master-data/departments`
- `GET/POST /master-data/designations`

### Audit Logs

- `GET /audit-logs`

### Products and Categories

- `GET /products/summary`
- `GET /products/export/excel`
- `GET /products/export/csv`
- `GET /products/sales-channels`
- `GET /products`
- `POST /products`
- `GET /products/:id`
- `PUT /products/:id`
- `PATCH /products/:id/status`
- `PATCH /products/:id/archive`
- `POST /products/:id/duplicate`
- `POST /products/:id/attributes`
- `POST /products/:id/variants`
- `PUT /products/variants/:variantId`
- `PATCH /products/variants/:variantId/status`
- `GET /products/variants/:variantId/prices`
- `POST /products/variants/:variantId/prices`
- `GET /products/variants/:variantId/effective-price`
- `GET/POST /product-categories`
- `PUT /product-categories/:id`
- `PATCH /product-categories/:id/status`

### Orders

- `GET /orders/dashboard`
- `GET /orders`
- `GET /orders/customer/:customerId/history`
- `GET /orders/export/excel`
- `GET /orders/export/csv`
- `GET /orders/:id`
- `POST /orders`
- `PATCH /orders/:id/status`
- `POST /orders/:id/payments`
- `POST /orders/:id/refunds`
- `POST /orders/:id/invoice`
- `GET /orders/:id/invoice`
- `POST /orders/:id/returns`

### Order Import

- `GET /order-import/template`
- `POST /order-import/preview`
- `POST /order-import/confirm`
- `GET /order-import/history`
- `GET /order-import/:id/error-report`

### Market Intelligence

The `/analytics` and `/analytics/geography/*` route families provide overview, KPI, map, state, city, PIN code, customer/order, revenue/profit, product-demand, sales-channel, trend, opportunity, filter metadata, Excel, and CSV operations.

### Expense Manager

- `GET /expenses`
- `GET /expenses/summary`
- `GET /expenses/:id`
- `POST /expenses`
- `PUT /expenses/:id`
- `POST /expenses/:id/confirm`
- `DELETE /expenses/:id`
- `GET /expenses/:id/attachment`
- `GET /expenses/reports/monthly`
- `GET /expenses/reports/yearly`
- `GET /expenses/export/excel`
- `GET /expenses/export/csv`
- `GET/POST /expense-categories`
- `PUT /expense-categories/:id`
- `PATCH /expense-categories/:id/status`
- `GET/POST /recurring-expenses`
- `PUT /recurring-expenses/:id`
- `PATCH /recurring-expenses/:id/status`
- `POST /recurring-expenses/:id/confirm`

## 11. Configuration

Typical backend environment variables:

- `NODE_ENV`
- `PORT`
- `DATABASE_URL`
- `API_PREFIX`
- `CORS_ORIGIN`
- `JWT_ACCESS_SECRET`
- `JWT_REFRESH_SECRET`
- `JWT_ACCESS_EXPIRATION`
- `JWT_REFRESH_EXPIRATION`
- `THROTTLE_TTL`
- `THROTTLE_LIMIT`

Docker defaults expose MySQL on port `3306`, the backend on `3000`, and the frontend on `80`.

## 12. Development Commands

### Backend

```bash
cd backend
npm install
npx prisma generate
npx prisma migrate dev
npm run prisma:seed
npm run start:dev
```

### Frontend

```bash
cd frontend
npm install
npm run start
```

### Docker

```bash
cd docker
docker-compose up -d --build
```

## 13. Testing and Validation

Backend unit coverage includes customer address and import behavior, customer DTO validation, dashboard, products, market intelligence, and DTOs.

Backend test scripts include Jest unit tests and E2E tests. Utility scripts provide synthetic data generation/cleanup/validation and database/analytics/OMS validation.

Frontend includes Karma/Jasmine configuration and an API-response interceptor test.

The seed and scripts should be considered development/bootstrap tooling rather than production data provisioning.

## 14. Current Gaps and Production Considerations

- Replace Docker and seed credentials before production use
- Restrict CORS and enable HTTPS
- Prefer secure, HTTP-only cookies for refresh tokens if browser security requirements change
- Add file-size, MIME, extension, and spreadsheet-complexity limits
- Add production database backup and restore procedures
- Keep warehouse, stock, and inventory features explicitly out of scope until a corresponding implementation exists
- Add comprehensive authorization tests for permission-bearing routes
- Add end-to-end coverage for order import, invoice, refund, and analytics workflows
- Review account lockout and permission stale-state behavior
- Document a production audit-retention and backup policy

## 15. Feature-Change Prompt

Use this template when requesting a DAMIRA feature change:

```text
Add the following feature to the DAMIRA by Gupta application:

Business requirement:
[Describe the user problem and outcome.]

Required permissions:
[MODULE:ACTION values.]

Frontend scope:
[Routes, components, forms, tables, filters, dialogs, responsive behavior.]

Backend scope:
[Controllers, DTOs, services, validation, permissions, transactions.]

Database scope:
[Entities, fields, enums, constraints, migrations, seed updates.]

Audit scope:
[Actions that must log old/new state.]

Data and API rules:
[Uniqueness, formats, referential integrity, pagination, exports.]

Acceptance criteria:
1. ...
2. ...

Non-functional requirements:
- Performance
- Security
- Concurrency
- Mobile behavior
- Accessibility
- Backward compatibility

Inspect existing patterns before implementation. Preserve authentication, RBAC,
audit logging, soft deletion, DTO validation, and transactional integrity.
Do not add unrelated inventory or stock behavior unless explicitly requested.
```
