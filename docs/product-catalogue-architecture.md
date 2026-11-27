# Product Catalogue and Order Management Architecture

## Existing project findings

- The application is an Angular standalone frontend and a NestJS modular monolith. API responses use the global success envelope and frontend permissions are based on `MODULE:ACTION`.
- The existing Prisma models already represent `ProductCategory`, `Product`, `ProductVariant`, `SalesChannel`, `Order`, `OrderItem`, `Customer`, and `CustomerAddress`. Existing customer and address records are reused.
- The configured local Prisma schema is SQLite; `schema.mysql.prisma` is the MySQL counterpart. There are no checked-in Prisma migrations. The local database currently has 7 categories, 13 products, 32 variants, 7 sales channels, 3,173 orders, and 7,525 order items.
- Existing product and variant rows are used by synthetic order generation and analytics. Product `sku` and variant price fields are retained for compatibility.
- Sales channels are already seeded. No configurable GST-rate model or pricing history exists; products have an HSN code but no tax-rate configuration. Orders already link to customer addresses and channels; order items reference variants.

## Proposed entity relationships

```mermaid
erDiagram
  CUSTOMER ||--o{ CUSTOMER_ADDRESS : has
  CUSTOMER ||--o{ PRODUCT_PRICE : receives
  CUSTOMER ||--o{ ORDER : places
  CUSTOMER_ADDRESS o|--o{ ORDER : delivery_address
  CUSTOMER_ADDRESS o|--o{ ORDER : billing_address

  PRODUCT_CATEGORY o|--o{ PRODUCT_CATEGORY : parent_of
  PRODUCT_CATEGORY ||--o{ PRODUCT : classifies
  PRODUCT ||--o{ PRODUCT_VARIANT : offers
  PRODUCT ||--o{ PRODUCT_ATTRIBUTE : defines
  PRODUCT ||--o{ PRODUCT_MEDIA : owns
  PRODUCT_VARIANT ||--o{ VARIANT_ATTRIBUTE_VALUE : configures
  PRODUCT_ATTRIBUTE ||--o{ VARIANT_ATTRIBUTE_VALUE : describes
  PRODUCT_VARIANT ||--o{ PRODUCT_PRICE : priced_as
  SALES_CHANNEL o|--o{ PRODUCT_PRICE : channel_price
  USER o|--o{ PRODUCT_PRICE : records_change
  PRODUCT_VARIANT ||--o{ ORDER_ITEM : sold_as
  ORDER ||--|{ ORDER_ITEM : contains
  SALES_CHANNEL ||--o{ ORDER : originates_from
```

`PRODUCT_CATEGORY`, `PRODUCT`, `PRODUCT_VARIANT`, `CUSTOMER`, `CUSTOMER_ADDRESS`, `SALES_CHANNEL`, `ORDER`, and `ORDER_ITEM` are existing tables. The catalogue phase extends the existing category/product models and adds flexible attribute values and effective-dated variant prices. Media records should store a storage key and metadata, not image bytes. Order-item price, SKU, product-name, HSN, and tax snapshots belong to the order-management phase so later catalogue edits cannot rewrite historical sales.

## Module architecture

- **Frontend:** lazy-loaded Product Management routes for catalogue, categories, and SKU/pricing. Typed API services call protected REST endpoints; UI permissions follow the existing auth service and `hasPermission` directive.
- **Backend:** a `ProductsModule` owns DTO validation, catalogue/category/variant/pricing services, controller routes, and audit events. It reuses Prisma, existing customers, channels, users, and audit logs.
- **Catalogue API:** paginated/filterable products and summary counts; product/category CRUD; nested variant CRUD; variant price history and effective-price lookup. Financial and order APIs are deferred to their named phases.
- **Authorization:** product read/create/edit/archive and pricing/category changes get explicit `PRODUCTS:*` permissions. Super Admin behavior remains in the existing guard; no authorization bypass is introduced.
- **Storage:** media metadata references configurable file/object storage. No storage adapter is currently configured, so a storage implementation must be selected before exposing upload endpoints; binary data will not be stored in MySQL.

## Risks and boundaries

1. **Database provider and migrations:** local development uses SQLite while the alternate schema targets MySQL, and no migration baseline is present. Keep both schemas aligned; do not run `db push` or deploy DDL against production as part of this phase.
2. **Legacy SKU/price columns:** existing products use `Product.sku` as a product identifier and variants contain inline prices. Preserve these columns and use them as compatibility fallbacks while new product-code and price-history data is introduced.
3. **Tax:** GST rates and business registration configuration do not exist yet. SKU tax fields and GST calculation are not inferred or hardcoded in the catalogue phase; backend tax configuration and order snapshots are Phase 2.
4. **Inventory:** there is no stock ledger. Low-stock counts must remain unavailable rather than showing invented values until inventory is implemented.
5. **Customer pricing:** customer-specific prices reference existing customer IDs and must not create parallel customer tables.
6. **External channels:** existing sales channels can be configured for pricing, but Amazon/Flipkart/website integrations are future adapters, not assumptions in the current phase.

## Delivery boundary

Phase 1 covers product categories, catalogue CRUD/search/pagination, variants/SKUs, and effective-dated pricing. Order entry, GST calculation, import workflows, payments, lifecycle, returns, invoices, analytics/dashboard integration, and external marketplace synchronization remain in their later phases.
