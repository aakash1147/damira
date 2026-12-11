# DAMIRA by Gupta — Complete Project Feature Document

> Purpose: This document describes the current implementation as a baseline for future feature work. Give this document to ChatGPT, Claude, or another coding assistant before requesting a feature change.

## 1. Project Summary

DAMIRA by Gupta is an internal business management system for an enterprise handling customers, employees, products, orders, warehouses, inventory, market intelligence, and audit activity.

The application is a **modular monolith**:

- Frontend: Angular 18 standalone application
- Backend: NestJS 10 REST API
- Database: MySQL 8
- ORM: Prisma 6
- Deployment: Docker Compose
- Intended users: employees and internal administrators
- Public registration: not supported

The system is organized into domain modules that can be changed independently inside the monolith and potentially extracted into services later.

## 2. Technology Stack

### 2.1 Frontend

- Angular 18
- TypeScript
- Angular standalone components
- Angular Material
- Angular Router with lazy-loaded components
- Angular Reactive Forms
- Angular Signals
- RxJS
- SCSS
- Plus Jakarta Sans and Material Icons
- JWT bearer HTTP interceptor
- Route guards for authentication and permissions
- Unsaved-change guard for inventory entry/count screens
- Browser `localStorage` for access token, refresh token, and current-user profile

### 2.2 Backend

- Node.js
- NestJS 10
- TypeScript
- Prisma ORM
- MySQL 8
- Passport JWT
- Argon2id password hashing
- `class-validator` and `class-transformer`
- Swagger/OpenAPI
- Helmet security headers
- CORS
- NestJS throttling
- ExcelJS and CSV parsing/export
- Multer for file uploads

### 2.3 Infrastructure

- Docker multi-stage builds
- Docker Compose
- Nginx serving the Angular production build
- Three application services: MySQL, backend, frontend
- Health check for MySQL
- Persistent MySQL Docker volume

## 3. Application Structure

```text
damira/
├── backend/
│   ├── prisma/
│   │   ├── schema.prisma
│   │   ├── migrations/
│   │   └── seed.ts
│   ├── scripts/
│   ├── src/
│   │   ├── auth/
│   │   ├── users/
│   │   ├── employees/
│   │   ├── roles/
│   │   ├── customers/
│   │   ├── customer-import/
│   │   ├── master-data/
│   │   ├── audit-logs/
│   │   ├── dashboard/
│   │   ├── products/
│   │   ├── orders/
│   │   ├── inventory/
│   │   ├── market-intelligence/
│   │   └── common/
│   └── test/
├── frontend/
│   └── src/app/
│       ├── core/
│       ├── features/
│       ├── layout/
│       └── environments/
├── docker/
│   └── docker-compose.yml
└── documentation/
```

## 4. Architecture and Request Flow

```text
Angular Standalone UI
  -> Angular JWT Interceptor
  -> NestJS REST API
  -> JwtAuthGuard
  -> PermissionsGuard
  -> Controller
  -> DTO ValidationPipe
  -> Domain Service
  -> Prisma
  -> MySQL
```

### 4.1 Standard API Response

Successful responses are wrapped by `TransformInterceptor`:

```json
{
  "success": true,
  "statusCode": 200,
  "data": {},
  "timestamp": "2026-12-12T00:00:00.000Z"
}
```

Paginated responses include `meta`:

```json
{
  "success": true,
  "statusCode": 200,
  "data": [],
  "meta": {
    "total": 100,
    "page": 1,
    "limit": 20,
    "totalPages": 5
  },
  "timestamp": "2026-12-12T00:00:00.000Z"
}
```

Error responses use:

```json
{
  "success": false,
  "statusCode": 400,
  "message": "Validation failed",
  "errors": [],
  "timestamp": "2026-12-12T00:00:00.000Z",
  "path": "/api/v1/resource"
}
```

### 4.2 Cross-Cutting Backend Behavior

- API prefix: `/api/v1`
- Swagger: `/api/docs`
- Global strict DTO validation
- Unknown DTO properties are rejected
- Request values are transformed where configured
- Helmet is enabled
- CORS is configured through environment settings
- Throttling is enabled globally
- All mutations should be audited through the audit logging domain
- Prisma interactive transactions are used for multi-record operations

## 5. Authentication and Security

### 5.1 Login

- Login endpoint: `POST /api/v1/auth/login`
- No public signup or registration endpoint exists
- Users sign in with username and password
- Password verification uses Argon2
- Users with inactive, locked, or deleted accounts cannot log in
- Five failed attempts trigger a lockout lasting 15 minutes
- Successful login clears failed attempts and stores login metadata

### 5.2 Token Design

- Access token lifetime: 15 minutes
- Refresh token lifetime: 7 days
- Refresh tokens are SHA-256 hashed before database storage
- Refresh-token records contain device information, IP address, expiry, and revoked status
- Refreshing a token revokes the old token and creates a new token pair
- Logout revokes the selected refresh token
- A 401 response causes the frontend interceptor to try silent refresh once and retry the original request
- Access tokens and refresh tokens are stored in browser `localStorage`

### 5.3 Password Management

- New employees receive a generated temporary password
- User accounts can require a password change
- Authenticated users can change their password
- Administrators can reset user passwords
- Password reset data includes reset token and expiry fields

### 5.4 Backend Authorization

- JWT authentication is a global guard
- Public routes use `@Public()`
- Route permissions use `@RequirePermissions(...)`
- The permissions guard compares the required `MODULE:ACTION` against the user's union of role permissions
- Super Admin bypasses normal permission checks
- Critical actions such as employee provisioning, role mapping, imports, order transitions, stock posting, and reversal are permission-gated

### 5.5 Frontend Authorization

- `authGuard` protects the authenticated layout
- `guestGuard` keeps unauthenticated-only login routes private from authenticated users
- `permissionGuard` protects routes from direct URL access
- `hasPermission` structural directive hides UI actions
- Navigation is generated dynamically from the user's permission list
- The frontend is a user experience guard only; the backend remains authoritative

## 6. Roles and Permission Matrix

### 6.1 Seeded Roles

1. `super-admin`: all permissions
2. `admin`: all permissions except `SETTINGS:MANAGE`
3. `manager`: operational and reporting permissions
4. `employee`: basic customer, product, order, and inventory visibility/actions

### 6.2 Permission Modules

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
| `INVENTORY` | `VIEW`, `CREATE_ENTRY`, `POST_ENTRY`, `ADJUST`, `STOCK_COUNT`, `REVERSE`, `VIEW_MOVEMENTS`, `IMPORT`, `EXPORT`, `MANAGE_WAREHOUSES` |
| `REPORTS` | `VIEW` |
| `SETTINGS` | `MANAGE` |

Permissions are many-to-many through roles and role-permission records. A user's effective permissions are the union of permissions assigned through all of their roles.

## 7. Main Frontend Routes

| Route | Permission | Feature |
|---|---|---|
| `/auth/login` | Public/guest | Login |
| `/dashboard` | No route permission | Internal summary dashboard |
| `/analytics/market-intelligence` | Analytics viewing | Market intelligence |
| `/crm/customers` | `CUSTOMERS:VIEW` | Customer list |
| `/crm/customers/new` | `CUSTOMERS:CREATE` | Create customer |
| `/crm/customers/:id` | `CUSTOMERS:VIEW` | Customer profile |
| `/crm/customers/:id/edit` | `CUSTOMERS:EDIT` | Edit customer |
| `/crm/import` | `CUSTOMERS:IMPORT` | Customer bulk import |
| `/orders` | `ORDERS:VIEW` | Order register |
| `/orders/new` | `ORDERS:CREATE` | Create order |
| `/orders/:id` | `ORDERS:VIEW` | Order detail |
| `/products` | `PRODUCTS:VIEW` | Product catalogue |
| `/products/categories` | Product view + category management | Categories |
| `/products/:id` | `PRODUCTS:VIEW` | Product detail |
| `/products/:id/edit` | `PRODUCTS:EDIT` | Product edit |
| `/inventory` | `INVENTORY:VIEW` | Stock overview |
| `/inventory/stock-entry` | `INVENTORY:CREATE_ENTRY` | Bulk stock entry |
| `/inventory/adjustment` | `INVENTORY:ADJUST` | Stock adjustment |
| `/inventory/stock-count` | `INVENTORY:STOCK_COUNT` | Physical count |
| `/inventory/import` | `INVENTORY:IMPORT` | Stock import |
| `/inventory/movements` | `INVENTORY:VIEW_MOVEMENTS` | Movement history |
| `/inventory/batches` | `INVENTORY:VIEW` | Batch and expiry |
| `/inventory/reports` | `INVENTORY:VIEW` | Stock reports |
| `/inventory/warehouses` | `INVENTORY:MANAGE_WAREHOUSES` | Warehouse management |
| `/company/employees` | `EMPLOYEES:VIEW` | Employee directory |
| `/company/employees/new` | `EMPLOYEES:CREATE` | Create employee |
| `/company/employees/:id/edit` | `EMPLOYEES:EDIT` | Edit employee |
| `/company/users` | `USERS:VIEW` | User accounts |
| `/company/roles` | `ROLES:VIEW` | Roles and permissions |
| `/master-data/geo` | `MASTER_DATA:VIEW` | Geography master |
| `/master-data/org` | `MASTER_DATA:VIEW` | Department/designation master |
| `/system/audit-logs` | `AUDIT_LOGS:VIEW` | Audit history |

## 8. Implemented Functional Modules

### 8.1 Dashboard

The dashboard combines customer, employee, and employee-activity summaries.

Customer summary:

- Total customers
- Customers by type
- Recent registrations
- Separate loading and permission/error states

Employee summary:

- Total employees
- Employees by status
- New hires

Employee activity:

- Recent employee-related audit records
- Audit action and timestamp information

The dashboard calls independent APIs so one section can fail without necessarily breaking the other sections.

### 8.2 Employee Management

Employee entities include:

- Unique employee code
- First name and last name
- Email and mobile numbers
- Gender and date of birth
- Date of joining
- Department and designation
- Reporting-manager hierarchy
- Status
- Profile image URL
- Notes
- Active/deleted state

Supported statuses:

- `ACTIVE`
- `PROBATION`
- `NOTICE_PERIOD`
- `RESIGNED`
- `TERMINATED`
- `SUSPENDED`

Employee creation also provisions a linked user account:

- A unique username is generated
- A secure temporary password is generated
- The account is linked one-to-one with the employee
- The new user is assigned roles during administrative onboarding
- The employee and user provisioning are expected to be transactional

Employee operations include list, detail, create, edit, status update, and soft deletion.

### 8.3 User Account Management

User accounts include:

- Employee relationship
- Username and email
- Argon2 password hash
- Account status
- Last login and login IP
- Failed login count
- Lockout timestamp
- Must-change-password flag
- Password reset fields
- Soft-deletion state
- Refresh-token history
- Roles

User statuses:

- `ACTIVE`
- `INACTIVE`
- `LOCKED`
- `PENDING_ACTIVATION`

Admin capabilities include:

- View user directory
- View user detail
- Change account status
- Reset password
- Assign or replace user roles

### 8.4 Role and Permission Management

Features:

- View built-in and custom roles
- View the complete permission catalog
- Create custom roles
- Update role-to-permission mappings
- Assign roles to users
- Expose effective permissions in the current-user profile

Role mappings are stored in join entities, allowing a user to hold multiple roles and role permissions to be managed dynamically.

### 8.5 Customer CRM

Customer profiles support:

- Individual, retailer, distributor, wholesaler, corporate, and bulk-buyer classifications
- Customer code
- First name and last name
- Company name
- Email and mobile
- Alternate mobile
- GSTIN
- PAN
- Date of birth
- Gender
- Lead/source value
- Internal notes
- Status
- Created/updated audit metadata
- Soft deletion

Customer statuses:

- `ACTIVE`
- `INACTIVE`
- `BLOCKED`
- `ARCHIVED`

The customer list supports:

- Text search
- Customer-type filtering
- Status filtering
- Server-side sorting
- Pagination
- CSV export
- Excel export

Indian validations include:

- 10-digit mobile number
- PIN code in the range `100000–999999`
- GSTIN format
- PAN format
- Valid email format

### 8.6 Multiple Customer Addresses

Each customer can have multiple addresses.

Address fields:

- Address label
- Address type
- Contact person
- Contact mobile
- Address lines
- Landmark
- Country
- State
- City
- District
- Postal/PIN code
- Default billing address flag
- Default shipping address flag
- Active/deleted state

Operations include:

- Add address
- Edit address
- Delete address
- Set default billing address
- Set default shipping address

Default-address operations should use one transaction to clear existing defaults and set the selected address. Address rows are restricted from deleting master-data references rather than orphaning geography data.

The customer detail page includes customer overview, address management, order history, and customer analytics derived from order history.

### 8.7 Customer Bulk Import

The import wizard accepts CSV or Excel files and provides:

1. Template download
2. File upload
3. Row-by-row preview and validation
4. Duplicate strategy selection
5. Import confirmation
6. Success/failure summary
7. Downloadable error report
8. Import history

Duplicate strategies:

- `SKIP`: leave existing customers unchanged
- `UPDATE`: update existing customer information
- `IMPORT_NEW`: create a separate customer record

Import rows store raw row JSON, row number, error code, and error reason.

Import statuses:

- `PENDING`
- `PROCESSING`
- `COMPLETED`
- `PARTIALLY_FAILED`
- `FAILED`

Validation and duplicate handling are completed in preview and confirmation stages. The process should be audited and import batches may be processed in chunks.

### 8.8 Master Data

Geographic master data:

- Countries
- States with GST codes
- Cities linked to states

Organizational master data:

- Departments
- Designations

Customer classifier master data:

- Customer types
- Address types

Geographic records support:

- Country/state/city lookups
- Record creation
- Active/inactive management
- Foreign-key validation

The seeded India geographic catalog provides country, state, city, and GST code support.

### 8.9 Audit Logs

Audit records contain:

- Optional user
- Action
- Module
- Record ID
- Old values JSON
- New values JSON
- IP address
- User agent
- Timestamp

The audit viewer supports module/action filtering and a detail modal showing before/after JSON values.

The audit system is read-oriented for users and write-oriented through domain mutations. It is intended to be immutable and retain enough context for investigations.

### 8.10 Product Catalogue

Products support:

- Category
- Product name and code
- SKU
- Slug
- Brand
- Product type
- HSN code
- Short and full descriptions
- Main image
- Ingredients
- Food type
- Storage instructions
- Shelf life
- Country of origin
- Manufacturer
- FSSAI reference
- Packer name and address
- Batch tracking
- Manufacturing-date tracking
- Expiry-date tracking
- Best-before information
- Allergen and nutritional information
- Dietary information
- Internal notes
- Active and archived states

Product categories support:

- Parent/child hierarchy
- Code
- Name
- Description
- Image
- Sort order
- Active status
- Product counts

Product variants/SKUs support:

- Variant name
- SKU and barcode
- Net quantity and unit
- Weight
- MRP
- Selling price
- Wholesale price
- Minimum bulk quantity
- Tax rate and tax-inclusive flag
- Discount
- Cost components
- Opening stock
- Reorder level
- Warehouse location
- Stock tracking
- Active status
- Attribute values

Cost components include:

- Purchase/cost price
- Manufacturing cost
- Packaging cost
- Label cost
- Other costs

Additional product capabilities:

- Product summary cards
- Search and filters
- Pagination
- Product duplicate operation
- Archive operation
- Variant creation and update
- Variant activation/deactivation
- Product attribute definitions
- Price-tier and effective-date pricing
- Pricing by channel or customer
- MRP, standard, wholesale, distributor, bulk, channel, and cost price types
- CSV/Excel export

### 8.11 Orders and Sales

The order system supports:

- Existing-customer orders
- Inline creation of a new customer
- Saved or order-specific billing/shipping addresses
- Retail, wholesale/bulk, marketplace, website, and manual order types
- Website, marketplace, WhatsApp, Instagram, offline, and bulk channels
- Order and line-item discounts
- Shipping and packaging costs
- Tax calculations
- Advance payments
- Due dates
- Customer and internal notes
- External marketplace order IDs
- Order status history
- Inventory reservations
- Payments
- Returns
- CSV/Excel exports

Order statuses:

- `DRAFT`
- `NEW`
- `CONFIRMED`
- `PROCESSING`
- `PACKED`
- `SHIPPED`
- `PARTIALLY_DELIVERED`
- `DELIVERED`
- `CANCELLED`
- `RETURN_REQUESTED`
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

Order financial fields include:

- Gross amount
- Discount
- Tax
- Shipping cost
- Packaging cost
- Allocated cost
- Product cost
- Marketplace fee
- Gateway fee
- Refund amount
- Net amount
- Amount paid
- Balance due
- Gross profit
- Profit margin
- Total units

Order workflows include:

- Create order
- Reserve inventory
- Transition status
- Record payment
- Record COD or remittance information
- Process return
- Restock approved return inventory
- Release/cancel reservations
- Preserve status history

The order detail page displays:

- Customer information
- Billing and delivery addresses
- Items and SKU quantities
- Payments
- Status timeline
- Inventory reservations
- Returns
- Financial summary
- Internal and customer notes

### 8.12 Stock and Inventory

The inventory module manages global and warehouse-level stock.

Stock records include:

- On-hand quantity
- Available quantity
- Reserved quantity
- Damaged quantity
- Expired quantity
- Reorder level
- Warehouse location
- Stock-tracking setting

Stock overview features:

- Total products
- Active SKUs
- On-hand units
- Reserved stock
- Available stock
- Low-stock SKUs
- Out-of-stock SKUs
- Damaged stock
- Expired stock
- Expiring batch counts
- Inventory valuation

Stock entry types:

- `OPENING_STOCK`
- `PURCHASE_STOCK`
- `PRODUCTION_STOCK`
- `STOCK_ADJUSTMENT`
- `CUSTOMER_RETURN`
- `OTHER_ADDITION`
- `DAMAGED_STOCK`
- `EXPIRED_STOCK`
- `WAREHOUSE_TRANSFER`

Stock entry lifecycle:

- `DRAFT`
- `POSTED`
- `REVERSED`
- `CANCELLED`

Stock entry features:

- One or more SKU lines
- Set-actual or delta adjustment mode
- Reason and notes
- Batch number
- Manufacturing and expiry dates
- Unit cost
- Supplier and external reference
- Idempotency key
- Post immediately or later
- Update draft
- Post
- Reverse
- Movement trace

Movement types include opening stock, purchase, production, sale, dispatch, reversal, cancellation, customer return, adjustment, damage, expiry, and warehouse transfer.

Warehouse features:

- Unique code
- Name
- Address and location
- Default warehouse
- Active state
- Per-warehouse stock balance
- Per-warehouse batches
- Transfers

Inventory transfers support:

- Source and target warehouse
- Multiple SKU lines
- Optional batch
- Quantity
- Idempotency key
- Transfer-in and transfer-out movements

### 8.13 Stock Batches and Expiry

Batch records contain:

- Variant
- Warehouse
- Batch number
- Manufacturing date
- Expiry date
- Best-before date
- Initial, on-hand, reserved, available, damaged, and expired quantities
- Status
- Notes

Batch statuses:

- `ACTIVE`
- `QUARANTINE`
- `EXPIRED`
- `DEPLETED`

Features:

- Expiry filters
- Expiring-in-30/60/90-day views
- Batch status update
- Batch traceability
- Batch movement history

### 8.14 Physical Stock Counts

Stock-count statuses:

- `DRAFT`
- `IN_PROGRESS`
- `SUBMITTED`
- `APPROVED`
- `CANCELLED`

A count includes:

- Count title and number
- Warehouse
- Category
- Count date
- Created and approved users
- SKU lines
- System stock
- Counted stock
- Variance
- Notes

The workflow supports:

- Create count
- Add eligible SKU lines
- Enter counts
- Submit
- Approve
- Create a resulting stock adjustment entry

### 8.15 Stock Import

Stock import supports CSV and Excel:

- Download template
- Preview rows
- Resolve variant/SKU
- Validate quantities and entry type
- Confirm import
- Create/update stock
- Generate error report
- Store upload history

### 8.16 Stock Reports

Available report types include:

- Current stock
- SKU-wise
- Product-wise
- Low stock
- Out of stock
- Movement
- Valuation
- Damaged
- Expiry
- Stock-count variance
- Warehouse stock

Reports can be filtered by category, warehouse, date range, and text search and exported to CSV or Excel.

### 8.17 Market Intelligence

Market intelligence is geography-oriented and uses order delivery addresses, not the customer's current address, for historical sales geography.

Supported analytics:

- Geography overview
- KPI summary
- State performance
- State detail
- City performance
- City detail
- PIN code performance
- Customer-versus-order analysis
- Revenue and profit analysis
- Product demand
- Sales-channel performance
- Growth trends
- Market opportunities
- Filter metadata
- Excel and CSV export

Key KPIs:

- Registered customers
- Active PIN codes
- Customers with and without orders
- Distinct ordering customers
- Total orders
- Net revenue
- Gross revenue
- Discounts
- Refunds
- Units sold
- Average order value
- Repeat customers
- Repeat-purchase rate
- Average orders per customer
- Gross profit
- Profit margin

Geography detail levels:

- State
- City
- PIN code
- Country
- Customer type
- Product
- Sales channel
- Order status
- Date range

The dashboard explicitly distinguishes unmapped delivery locations from known location hierarchy values.

## 9. Core Database Entities

### 9.1 Identity and Authorization

- `Department`
- `Designation`
- `Employee`
- `User`
- `Role`
- `Permission`
- `UserRole`
- `RolePermission`
- `RefreshToken`

### 9.2 Geography and CRM

- `Country`
- `State`
- `City`
- `CustomerType`
- `AddressType`
- `Customer`
- `CustomerAddress`
- `CustomerImport`
- `CustomerImportError`

### 9.3 Product Catalogue

- `ProductCategory`
- `Product`
- `ProductVariant`
- `ProductAttribute`
- `ProductVariantAttributeValue`
- `ProductVariantInventory`
- `ProductMedia`
- `ProductVariantPrice`
- `ProductChannelListing`
- `SalesChannel`

### 9.4 Orders

- `Order`
- `OrderItem`
- `OrderPayment`
- `OrderStatusHistory`
- `InventoryReservation`
- `OrderReturn`

### 9.5 Inventory

- `Warehouse`
- `WarehouseStockBalance`
- `StockBatch`
- `InventoryMovement`
- `StockEntry`
- `StockEntryItem`
- `StockCount`
- `StockCountItem`
- `StockImport`
- `StockImportError`

### 9.6 Audit

- `AuditLog`

Important database conventions:

- UUID primary keys
- InnoDB and foreign-key integrity
- Soft deletion for customers, addresses, employees, and users
- Unique codes for users, employees, products, variants, orders, warehouses, and batches
- Database indexes on common filters and foreign keys
- Relational master data for geography and classifiers

## 10. Backend API Route Catalog

All routes below are under `/api/v1`.

### Authentication

- `POST /auth/login`
- `POST /auth/refresh-token`
- `POST /auth/logout`
- `POST /auth/change-password`
- `GET /auth/me`

### Dashboard

- `GET /dashboard/customers`
- `GET /dashboard/employees`
- `GET /dashboard/employee-activities`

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

### Products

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

### Product Categories

- `GET /product-categories`
- `POST /product-categories`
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
- `POST /orders/:id/returns`

### Inventory

- `GET /inventory/overview`
- `GET /inventory/stock`
- `GET /inventory/sku/:variantId`
- `GET /inventory/stock-entries`
- `POST /inventory/stock-entries`
- `GET /inventory/stock-entries/:id`
- `PUT /inventory/stock-entries/:id`
- `POST /inventory/stock-entries/:id/post`
- `POST /inventory/stock-entries/:id/reverse`
- `POST /inventory/adjust`
- `POST /inventory/purchase-receipt`
- `GET /inventory/movements`
- `GET/POST /inventory/stock-counts`
- `GET /inventory/stock-counts/:id`
- `PUT /inventory/stock-counts/:id/items`
- `POST /inventory/stock-counts/:id/approve`
- `GET /inventory/import/template`
- `POST /inventory/import/preview`
- `POST /inventory/import/confirm`
- `GET /inventory/import/history`
- `GET /inventory/import/:id/error-report`
- `GET /inventory/batches`
- `GET /inventory/batches/:id`
- `PATCH /inventory/batches/:id/status`
- `GET/POST /inventory/warehouses`
- `PUT /inventory/warehouses/:id`
- `POST /inventory/transfers`
- `GET /inventory/reports/:reportType`
- `GET /inventory/reports/:reportType/export`

### Market Intelligence

- Geography overview, KPIs, state, city, PIN code, customer-versus-order, revenue/profit, product demand, channel, trend, opportunity, filter metadata, and CSV/Excel export endpoints under `/analytics` and `/analytics/geography/*`.

## 11. Frontend State and UI Patterns

- Standalone components are preferred
- Feature components are lazy loaded
- Signals are used for reactive component state
- Computed signals derive permissions and navigation visibility
- Material components provide tables, dialogs, menus, inputs, buttons, chips, progress bars, and cards
- Repeated list pages use search, filters, pagination, loading state, and export state
- Forms use Angular Reactive Forms
- Mutations display success/error feedback through snack bars or inline errors
- The layout is responsive with a collapsible sidebar
- Sidebar items are hidden based on permissions
- `localStorage` stores authentication state

## 12. Data Integrity and Transaction Requirements

The implementation uses transactions or expected transaction boundaries for:

- Employee and user onboarding
- Default customer billing/shipping addresses
- Customer imports
- Order creation
- Order status transitions
- Payment recording
- Return and restock processing
- Inventory reservation
- Stock entry posting/reversal
- Stock count approval
- Warehouse transfer
- Stock import confirmation
- Product and variant creation
- Price history updates

The system should preserve referential integrity and not perform partial writes for a transaction that represents one business operation.

## 13. Configuration

### 13.1 Required Environment Variables

```dotenv
APP_NAME="DAMIRA by Gupta"
NODE_ENV=development
PORT=3000
API_PREFIX=api/v1
DATABASE_URL="mysql://user:password@host:3306/database"
JWT_ACCESS_SECRET="replace-with-strong-secret"
JWT_ACCESS_EXPIRATION="900s"
JWT_REFRESH_SECRET="replace-with-strong-secret"
JWT_REFRESH_EXPIRATION="7d"
CORS_ORIGIN="http://localhost:4200"
THROTTLE_TTL=60
THROTTLE_LIMIT=100
```

Use URL-encoded database passwords.

### 13.2 Docker Defaults

- Frontend: port `80`
- Backend: port `3000`
- MySQL: port `3306`
- Frontend container: Nginx
- Backend container: NestJS production build
- MySQL data: named Docker volume

## 14. Development and Build Commands

### Backend

```bash
cd backend
npm install
npx prisma generate
npx prisma migrate dev
npm run prisma:seed
npm run start:dev
npm test
npm run test:e2e
npm run build
```

### Frontend

```bash
cd frontend
npm install
npm start
npm test
npm run build
```

### Docker

```bash
cd docker
docker-compose up -d --build
```

## 15. Seeded Bootstrap Information

The seed process creates:

- Permission catalog
- Built-in roles
- Role-permission mappings
- Geographic catalog
- Department and designation records
- Customer/address classifications
- Sales channels
- Super Admin account

The README identifies the seeded Super Admin:

- Username: `superadmin`
- Password: `DamiraAdmin2026!`

For any public deployment, these seed credentials must be changed and seed secrets must not be exposed.

## 16. Testing and Validation Assets

Backend tests include:

- Unit tests for customers
- Unit tests for dashboard
- Unit tests for inventory
- Unit tests for market intelligence
- Unit tests for products
- Auth E2E tests
- Customer E2E tests

Backend utility scripts include:

- Synthetic data generation
- Synthetic data cleanup
- Synthetic data validation
- Database audit
- Database backup
- Database cleanup
- Permission checks
- OMS and inventory E2E scripts
- Analytics API testing

Frontend tests exist under components and interceptors and use Karma/Jasmine.

## 17. Security and Production Considerations

Required for future work:

- Replace development secrets in `.env.example`, Docker defaults, and seed data
- Do not expose seed credentials in production
- Restrict CORS to approved origins
- Keep refresh-token and access-token secrets separate
- Prefer HTTP-only secure cookies for future refresh-token storage if browser security requirements change
- Review account lockout behavior and stale permissions
- Enable HTTPS in deployment
- Protect file uploads by size, MIME type, and extension
- Add malware or spreadsheet complexity limits to imports
- Add production database backups
- Implement centralized structured logging
- Add server-side audit retention policy
- Review Prisma transactions for race conditions
- Enforce unique warehouse defaults and customer address defaults at application and database levels
- Add automated authorization tests for every permission-bearing action

## 18. Known UX and Implementation Gaps

Treat these as known areas requiring explicit decisions before feature work:

- Notifications UI exists, but there is no visible notification entity or workflow.
- Settings module is seeded but no dedicated settings route/module is fully present.
- There are seeded `REPORTS:VIEW` and `SETTINGS:MANAGE` permissions, but feature surfaces should be verified before new work assumes full implementation.
- Customer detail and order history are implemented more completely than older README placeholders suggest.
- Legacy or generated database archives exist but should not be treated as source of truth.
- Docker Compose defaults contain credentials; production overrides are mandatory.
- Some analytics routes have duplicate geography/non-geography aliases.
- Browser token storage is a security tradeoff and can be hardened later.
- Feature tests are not yet comprehensive across the entire application.

## 19. Recommended Future-Feature Prompt Template

Paste this section with the project document, then fill in the requested feature:

```text
We are adding a feature to the DAMIRA by Gupta application.

Project baseline:
- Angular 18 standalone frontend
- NestJS 10 modular-monolith backend
- Prisma 6 + MySQL 8
- JWT authentication and granular RBAC
- Existing modules: auth, users, employees, roles, customers, customer imports,
  master data, audit logs, dashboard, products, orders, inventory, and analytics
- API prefix: /api/v1
- Standard success/error response format documented in PROJECT_FEATURE_DOCUMENT.md
- Preserve soft deletion, audit logs, Prisma transactions, DTO validation, and permission checks

Requested feature:
[Describe the feature in business terms.]

User story:
[Who uses it, why they need it, and what outcome they expect.]

Required permissions:
[MODULE:ACTION values and whether Super Admin should have it.]

Frontend changes:
[Routes, pages, components, fields, filters, tables, dialogs, exports, responsive behavior.]

Backend changes:
[Controllers, DTOs, services, entities, indexes, migrations, transactions, API contracts.]

Database changes:
[Tables, fields, enums, constraints, migrations, seed data.]

Validation rules:
[Required fields, formats, ranges, uniqueness, referential rules.]

Audit requirements:
[Which actions must create AuditLog entries and what before/after values are required.]

Integrations:
[Email, SMS, payment provider, marketplace, file storage, or external service.]

Acceptance criteria:
1. ...
2. ...
3. ...

Non-functional requirements:
- Performance
- File size or row limits
- Concurrency behavior
- Mobile/responsive behavior
- Accessibility
- Error handling
- Backward compatibility

Do not change unrelated modules. Inspect existing patterns before implementation.
Provide:
1. Affected files
2. Database migration and rollback plan
3. API request/response examples
4. Permission updates
5. Seed updates
6. Frontend and backend implementation
7. Focused unit/E2E tests
8. Build/test verification
```

