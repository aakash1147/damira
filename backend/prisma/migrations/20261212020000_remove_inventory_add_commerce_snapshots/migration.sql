-- DropForeignKey
ALTER TABLE `inventory_movements` DROP FOREIGN KEY `inventory_movements_batch_id_fkey`;

-- DropForeignKey
ALTER TABLE `inventory_movements` DROP FOREIGN KEY `inventory_movements_created_by_id_fkey`;

-- DropForeignKey
ALTER TABLE `inventory_movements` DROP FOREIGN KEY `inventory_movements_reversed_movement_id_fkey`;

-- DropForeignKey
ALTER TABLE `inventory_movements` DROP FOREIGN KEY `inventory_movements_stock_entry_id_fkey`;

-- DropForeignKey
ALTER TABLE `inventory_movements` DROP FOREIGN KEY `inventory_movements_variant_id_fkey`;

-- DropForeignKey
ALTER TABLE `inventory_movements` DROP FOREIGN KEY `inventory_movements_warehouse_id_fkey`;

-- DropForeignKey
ALTER TABLE `inventory_reservations` DROP FOREIGN KEY `inventory_reservations_order_id_fkey`;

-- DropForeignKey
ALTER TABLE `inventory_reservations` DROP FOREIGN KEY `inventory_reservations_variant_id_fkey`;

-- DropForeignKey
ALTER TABLE `product_variant_inventory` DROP FOREIGN KEY `product_variant_inventory_variant_id_fkey`;

-- DropForeignKey
ALTER TABLE `stock_batches` DROP FOREIGN KEY `stock_batches_variant_id_fkey`;

-- DropForeignKey
ALTER TABLE `stock_batches` DROP FOREIGN KEY `stock_batches_warehouse_id_fkey`;

-- DropForeignKey
ALTER TABLE `stock_count_items` DROP FOREIGN KEY `stock_count_items_batch_id_fkey`;

-- DropForeignKey
ALTER TABLE `stock_count_items` DROP FOREIGN KEY `stock_count_items_stock_count_id_fkey`;

-- DropForeignKey
ALTER TABLE `stock_count_items` DROP FOREIGN KEY `stock_count_items_variant_id_fkey`;

-- DropForeignKey
ALTER TABLE `stock_counts` DROP FOREIGN KEY `stock_counts_approved_by_id_fkey`;

-- DropForeignKey
ALTER TABLE `stock_counts` DROP FOREIGN KEY `stock_counts_category_id_fkey`;

-- DropForeignKey
ALTER TABLE `stock_counts` DROP FOREIGN KEY `stock_counts_created_by_id_fkey`;

-- DropForeignKey
ALTER TABLE `stock_counts` DROP FOREIGN KEY `stock_counts_warehouse_id_fkey`;

-- DropForeignKey
ALTER TABLE `stock_entries` DROP FOREIGN KEY `stock_entries_created_by_id_fkey`;

-- DropForeignKey
ALTER TABLE `stock_entries` DROP FOREIGN KEY `stock_entries_posted_by_id_fkey`;

-- DropForeignKey
ALTER TABLE `stock_entries` DROP FOREIGN KEY `stock_entries_reversed_by_id_fkey`;

-- DropForeignKey
ALTER TABLE `stock_entries` DROP FOREIGN KEY `stock_entries_target_warehouse_id_fkey`;

-- DropForeignKey
ALTER TABLE `stock_entries` DROP FOREIGN KEY `stock_entries_warehouse_id_fkey`;

-- DropForeignKey
ALTER TABLE `stock_entry_items` DROP FOREIGN KEY `stock_entry_items_batch_id_fkey`;

-- DropForeignKey
ALTER TABLE `stock_entry_items` DROP FOREIGN KEY `stock_entry_items_stock_entry_id_fkey`;

-- DropForeignKey
ALTER TABLE `stock_entry_items` DROP FOREIGN KEY `stock_entry_items_variant_id_fkey`;

-- DropForeignKey
ALTER TABLE `stock_import_errors` DROP FOREIGN KEY `stock_import_errors_import_id_fkey`;

-- DropForeignKey
ALTER TABLE `stock_imports` DROP FOREIGN KEY `stock_imports_uploaded_by_id_fkey`;

-- DropForeignKey
ALTER TABLE `stock_imports` DROP FOREIGN KEY `stock_imports_warehouse_id_fkey`;

-- DropForeignKey
ALTER TABLE `warehouse_stock_balances` DROP FOREIGN KEY `warehouse_stock_balances_variant_id_fkey`;

-- DropForeignKey
ALTER TABLE `warehouse_stock_balances` DROP FOREIGN KEY `warehouse_stock_balances_warehouse_id_fkey`;

-- AlterTable
ALTER TABLE `order_items` ADD COLUMN `product_id` VARCHAR(191) NULL,
    ADD COLUMN `product_name_snapshot` VARCHAR(191) NULL,
    ADD COLUMN `sku_snapshot` VARCHAR(191) NULL,
    ADD COLUMN `variant_name_snapshot` VARCHAR(191) NULL;

-- AlterTable
ALTER TABLE `order_returns` DROP COLUMN `restock_approved`,
    MODIFY `status` VARCHAR(191) NOT NULL DEFAULT 'RECORDED';

-- AlterTable
ALTER TABLE `order_status_history` MODIFY `from_status` ENUM('DRAFT', 'NEW', 'PENDING_CONFIRMATION', 'CONFIRMED', 'PROCESSING', 'PACKED', 'DISPATCHED', 'SHIPPED', 'PARTIALLY_DELIVERED', 'DELIVERED', 'CANCELLED', 'RETURN_REQUESTED', 'PARTIALLY_RETURNED', 'RETURNED', 'PARTIALLY_REFUNDED', 'REFUNDED') NULL,
    MODIFY `to_status` ENUM('DRAFT', 'NEW', 'PENDING_CONFIRMATION', 'CONFIRMED', 'PROCESSING', 'PACKED', 'DISPATCHED', 'SHIPPED', 'PARTIALLY_DELIVERED', 'DELIVERED', 'CANCELLED', 'RETURN_REQUESTED', 'PARTIALLY_RETURNED', 'RETURNED', 'PARTIALLY_REFUNDED', 'REFUNDED') NOT NULL;

-- AlterTable
ALTER TABLE `orders` ADD COLUMN `billing_address_snapshot` JSON NULL,
    ADD COLUMN `has_reliable_cost` BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN `import_batch_id` VARCHAR(191) NULL,
    ADD COLUMN `sales_employee_id` VARCHAR(191) NULL,
    ADD COLUMN `shipping_address_snapshot` JSON NULL,
    ADD COLUMN `shipping_city_id` VARCHAR(191) NULL,
    ADD COLUMN `shipping_country_id` VARCHAR(191) NULL,
    ADD COLUMN `shipping_postal_code` VARCHAR(191) NULL,
    ADD COLUMN `shipping_state_id` VARCHAR(191) NULL,
    MODIFY `order_type` ENUM('RETAIL', 'WHOLESALE', 'WHOLESALE_BULK', 'BULK', 'CORPORATE', 'SAMPLE', 'REPLACEMENT', 'MARKETPLACE', 'WEBSITE', 'MANUAL') NOT NULL DEFAULT 'RETAIL',
    MODIFY `status` ENUM('DRAFT', 'NEW', 'PENDING_CONFIRMATION', 'CONFIRMED', 'PROCESSING', 'PACKED', 'DISPATCHED', 'SHIPPED', 'PARTIALLY_DELIVERED', 'DELIVERED', 'CANCELLED', 'RETURN_REQUESTED', 'PARTIALLY_RETURNED', 'RETURNED', 'PARTIALLY_REFUNDED', 'REFUNDED') NOT NULL DEFAULT 'CONFIRMED';

-- AlterTable
ALTER TABLE `product_variants` DROP COLUMN `opening_stock`,
    DROP COLUMN `reorder_level`,
    DROP COLUMN `stock_tracking_enabled`,
    DROP COLUMN `warehouse_location`;

-- AlterTable
ALTER TABLE `products` DROP COLUMN `batch_tracking_enabled`,
    DROP COLUMN `expiry_date_tracking`,
    DROP COLUMN `manufacturing_date_tracking`;

-- DropTable
DROP TABLE `inventory_movements`;

-- DropTable
DROP TABLE `inventory_reservations`;

-- DropTable
DROP TABLE `product_variant_inventory`;

-- DropTable
DROP TABLE `stock_batches`;

-- DropTable
DROP TABLE `stock_count_items`;

-- DropTable
DROP TABLE `stock_counts`;

-- DropTable
DROP TABLE `stock_entries`;

-- DropTable
DROP TABLE `stock_entry_items`;

-- DropTable
DROP TABLE `stock_import_errors`;

-- DropTable
DROP TABLE `stock_imports`;

-- DropTable
DROP TABLE `warehouse_stock_balances`;

-- DropTable
DROP TABLE `warehouses`;

-- CreateTable
CREATE TABLE `order_refunds` (
    `id` VARCHAR(191) NOT NULL,
    `refund_number` VARCHAR(191) NOT NULL,
    `order_id` VARCHAR(191) NOT NULL,
    `amount` DOUBLE NOT NULL,
    `refund_method` ENUM('CASH', 'UPI', 'BANK_TRANSFER', 'CARD', 'COD', 'PAYMENT_GATEWAY', 'CREDIT', 'OTHER') NOT NULL DEFAULT 'BANK_TRANSFER',
    `refund_ref` VARCHAR(191) NULL,
    `reason` VARCHAR(191) NOT NULL,
    `notes` VARCHAR(191) NULL,
    `refunded_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `recorded_by_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `order_refunds_refund_number_key`(`refund_number`),
    INDEX `order_refunds_order_id_idx`(`order_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `order_invoices` (
    `id` VARCHAR(191) NOT NULL,
    `invoice_number` VARCHAR(191) NOT NULL,
    `order_id` VARCHAR(191) NOT NULL,
    `invoice_date` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `customer_name_snapshot` VARCHAR(191) NOT NULL,
    `customer_email_snapshot` VARCHAR(191) NULL,
    `customer_mobile_snapshot` VARCHAR(191) NULL,
    `billing_address_snapshot` JSON NULL,
    `shipping_address_snapshot` JSON NULL,
    `items_snapshot` JSON NOT NULL,
    `subtotal` DOUBLE NOT NULL DEFAULT 0,
    `discount_amount` DOUBLE NOT NULL DEFAULT 0,
    `tax_amount` DOUBLE NOT NULL DEFAULT 0,
    `shipping_cost` DOUBLE NOT NULL DEFAULT 0,
    `grand_total` DOUBLE NOT NULL DEFAULT 0,
    `notes` VARCHAR(191) NULL,
    `generated_by_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `order_invoices_invoice_number_key`(`invoice_number`),
    UNIQUE INDEX `order_invoices_order_id_key`(`order_id`),
    INDEX `order_invoices_invoice_date_idx`(`invoice_date`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `order_imports` (
    `id` VARCHAR(191) NOT NULL,
    `file_name` VARCHAR(191) NOT NULL,
    `file_size` INTEGER NOT NULL,
    `file_format` VARCHAR(191) NOT NULL,
    `status` ENUM('PENDING', 'PROCESSING', 'COMPLETED', 'PARTIALLY_FAILED', 'FAILED') NOT NULL DEFAULT 'PENDING',
    `total_records` INTEGER NOT NULL DEFAULT 0,
    `success_records` INTEGER NOT NULL DEFAULT 0,
    `failed_records` INTEGER NOT NULL DEFAULT 0,
    `error_report_url` VARCHAR(191) NULL,
    `uploaded_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `completed_at` DATETIME(3) NULL,

    INDEX `order_imports_uploaded_by_id_idx`(`uploaded_by_id`),
    INDEX `order_imports_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `order_import_errors` (
    `id` VARCHAR(191) NOT NULL,
    `import_id` VARCHAR(191) NOT NULL,
    `row_number` INTEGER NOT NULL,
    `raw_row_data` JSON NOT NULL,
    `error_code` VARCHAR(191) NOT NULL,
    `error_reason` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `order_import_errors_import_id_idx`(`import_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `order_items_product_id_idx` ON `order_items`(`product_id`);

-- CreateIndex
CREATE INDEX `orders_sales_employee_id_idx` ON `orders`(`sales_employee_id`);

-- CreateIndex
CREATE INDEX `orders_shipping_state_id_idx` ON `orders`(`shipping_state_id`);

-- CreateIndex
CREATE INDEX `orders_shipping_city_id_idx` ON `orders`(`shipping_city_id`);

-- CreateIndex
CREATE INDEX `orders_shipping_postal_code_idx` ON `orders`(`shipping_postal_code`);

-- CreateIndex
CREATE INDEX `orders_channel_id_external_order_id_idx` ON `orders`(`channel_id`, `external_order_id`);

-- AddForeignKey
ALTER TABLE `orders` ADD CONSTRAINT `orders_sales_employee_id_fkey` FOREIGN KEY (`sales_employee_id`) REFERENCES `employees`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `orders` ADD CONSTRAINT `orders_shipping_country_id_fkey` FOREIGN KEY (`shipping_country_id`) REFERENCES `countries`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `orders` ADD CONSTRAINT `orders_shipping_state_id_fkey` FOREIGN KEY (`shipping_state_id`) REFERENCES `states`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `orders` ADD CONSTRAINT `orders_shipping_city_id_fkey` FOREIGN KEY (`shipping_city_id`) REFERENCES `cities`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `order_items` ADD CONSTRAINT `order_items_product_id_fkey` FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `order_refunds` ADD CONSTRAINT `order_refunds_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `order_refunds` ADD CONSTRAINT `order_refunds_recorded_by_id_fkey` FOREIGN KEY (`recorded_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `order_invoices` ADD CONSTRAINT `order_invoices_order_id_fkey` FOREIGN KEY (`order_id`) REFERENCES `orders`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `order_invoices` ADD CONSTRAINT `order_invoices_generated_by_id_fkey` FOREIGN KEY (`generated_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `order_imports` ADD CONSTRAINT `order_imports_uploaded_by_id_fkey` FOREIGN KEY (`uploaded_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `order_import_errors` ADD CONSTRAINT `order_import_errors_import_id_fkey` FOREIGN KEY (`import_id`) REFERENCES `order_imports`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill historical product/variant snapshots on existing order_items
UPDATE `order_items` oi
INNER JOIN `product_variants` pv ON oi.`variant_id` = pv.`id`
INNER JOIN `products` p ON pv.`product_id` = p.`id`
SET
  oi.`product_id` = p.`id`,
  oi.`product_name_snapshot` = p.`name`,
  oi.`sku_snapshot` = pv.`sku`,
  oi.`variant_name_snapshot` = pv.`name`
WHERE oi.`product_id` IS NULL;

-- Backfill reliable cost flag on existing orders
UPDATE `orders`
SET `has_reliable_cost` = (`product_cost` > 0);

-- Backfill historical shipping geography & address snapshots from customer_addresses
UPDATE `orders` o
INNER JOIN `customer_addresses` da ON o.`delivery_address_id` = da.`id`
LEFT JOIN `countries` dc ON da.`country_id` = dc.`id`
LEFT JOIN `states` ds ON da.`state_id` = ds.`id`
LEFT JOIN `cities` dci ON da.`city_id` = dci.`id`
SET
  o.`shipping_country_id` = da.`country_id`,
  o.`shipping_state_id` = da.`state_id`,
  o.`shipping_city_id` = da.`city_id`,
  o.`shipping_postal_code` = da.`postal_code`,
  o.`shipping_address_snapshot` = JSON_OBJECT(
    'id', da.`id`,
    'addressLabel', da.`address_label`,
    'contactPersonName', da.`contact_person_name`,
    'contactMobile', da.`contact_mobile`,
    'addressLine1', da.`address_line_1`,
    'addressLine2', da.`address_line_2`,
    'landmark', da.`landmark`,
    'countryId', da.`country_id`,
    'countryName', dc.`name`,
    'stateId', da.`state_id`,
    'stateName', ds.`name`,
    'cityId', da.`city_id`,
    'cityName', dci.`name`,
    'district', da.`district`,
    'postalCode', da.`postal_code`
  )
WHERE o.`delivery_address_id` IS NOT NULL AND o.`shipping_address_snapshot` IS NULL;

-- Backfill billing address snapshot from billing_address_id
UPDATE `orders` o
INNER JOIN `customer_addresses` ba ON o.`billing_address_id` = ba.`id`
LEFT JOIN `countries` bc ON ba.`country_id` = bc.`id`
LEFT JOIN `states` bs ON ba.`state_id` = bs.`id`
LEFT JOIN `cities` bci ON ba.`city_id` = bci.`id`
SET
  o.`billing_address_snapshot` = JSON_OBJECT(
    'id', ba.`id`,
    'addressLabel', ba.`address_label`,
    'contactPersonName', ba.`contact_person_name`,
    'contactMobile', ba.`contact_mobile`,
    'addressLine1', ba.`address_line_1`,
    'addressLine2', ba.`address_line_2`,
    'landmark', ba.`landmark`,
    'countryId', ba.`country_id`,
    'countryName', bc.`name`,
    'stateId', ba.`state_id`,
    'stateName', bs.`name`,
    'cityId', ba.`city_id`,
    'cityName', bci.`name`,
    'district', ba.`district`,
    'postalCode', ba.`postal_code`
  )
WHERE o.`billing_address_id` IS NOT NULL AND o.`billing_address_snapshot` IS NULL;

-- Remove obsolete INVENTORY permissions cleanly
DELETE rp FROM `role_permissions` rp
INNER JOIN `permissions` p ON rp.`permission_id` = p.`id`
WHERE p.`module` = 'INVENTORY';
DELETE FROM `permissions` WHERE `module` = 'INVENTORY';

