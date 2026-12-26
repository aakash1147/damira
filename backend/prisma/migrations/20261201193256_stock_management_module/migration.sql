-- AlterTable
ALTER TABLE `inventory_movements` ADD COLUMN `batch_id` VARCHAR(191) NULL,
    ADD COLUMN `new_quantity` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `notes` TEXT NULL,
    ADD COLUMN `previous_quantity` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `reference_number` VARCHAR(191) NULL,
    ADD COLUMN `reversed_movement_id` VARCHAR(191) NULL,
    ADD COLUMN `stock_entry_id` VARCHAR(191) NULL,
    ADD COLUMN `warehouse_id` VARCHAR(191) NULL,
    MODIFY `movement_type` ENUM('OPENING_STOCK', 'PURCHASE', 'PURCHASE_RECEIPT', 'PRODUCTION', 'SALE', 'ORDER_DISPATCH', 'SALE_REVERSAL', 'ORDER_CANCELLATION', 'CUSTOMER_RETURN', 'ADJUSTMENT', 'DAMAGE', 'EXPIRED', 'TRANSFER', 'TRANSFER_IN', 'TRANSFER_OUT', 'REVERSAL') NOT NULL;

-- AlterTable
ALTER TABLE `product_variant_inventory` ADD COLUMN `expired_stock` INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN `on_hand_stock` INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE `warehouses` (
    `id` VARCHAR(191) NOT NULL,
    `code` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `address` VARCHAR(191) NULL,
    `city` VARCHAR(191) NULL,
    `state` VARCHAR(191) NULL,
    `is_default` BOOLEAN NOT NULL DEFAULT false,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `warehouses_code_key`(`code`),
    INDEX `warehouses_is_active_idx`(`is_active`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `warehouse_stock_balances` (
    `id` VARCHAR(191) NOT NULL,
    `variant_id` VARCHAR(191) NOT NULL,
    `warehouse_id` VARCHAR(191) NOT NULL,
    `on_hand_quantity` INTEGER NOT NULL DEFAULT 0,
    `reserved_quantity` INTEGER NOT NULL DEFAULT 0,
    `available_quantity` INTEGER NOT NULL DEFAULT 0,
    `damaged_quantity` INTEGER NOT NULL DEFAULT 0,
    `expired_quantity` INTEGER NOT NULL DEFAULT 0,
    `reorder_level` INTEGER NOT NULL DEFAULT 0,
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `warehouse_stock_balances_warehouse_id_idx`(`warehouse_id`),
    INDEX `warehouse_stock_balances_available_quantity_idx`(`available_quantity`),
    UNIQUE INDEX `warehouse_stock_balances_variant_id_warehouse_id_key`(`variant_id`, `warehouse_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `stock_batches` (
    `id` VARCHAR(191) NOT NULL,
    `variant_id` VARCHAR(191) NOT NULL,
    `warehouse_id` VARCHAR(191) NOT NULL,
    `batch_number` VARCHAR(191) NOT NULL,
    `manufacturing_date` DATETIME(3) NULL,
    `expiry_date` DATETIME(3) NULL,
    `best_before_date` DATETIME(3) NULL,
    `initial_quantity` INTEGER NOT NULL DEFAULT 0,
    `on_hand_quantity` INTEGER NOT NULL DEFAULT 0,
    `reserved_quantity` INTEGER NOT NULL DEFAULT 0,
    `available_quantity` INTEGER NOT NULL DEFAULT 0,
    `damaged_quantity` INTEGER NOT NULL DEFAULT 0,
    `expired_quantity` INTEGER NOT NULL DEFAULT 0,
    `status` ENUM('ACTIVE', 'QUARANTINE', 'EXPIRED', 'DEPLETED') NOT NULL DEFAULT 'ACTIVE',
    `notes` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `stock_batches_expiry_date_idx`(`expiry_date`),
    INDEX `stock_batches_variant_id_status_idx`(`variant_id`, `status`),
    UNIQUE INDEX `stock_batches_variant_id_warehouse_id_batch_number_key`(`variant_id`, `warehouse_id`, `batch_number`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `stock_entries` (
    `id` VARCHAR(191) NOT NULL,
    `reference_number` VARCHAR(191) NOT NULL,
    `entry_type` ENUM('OPENING_STOCK', 'PURCHASE_STOCK', 'PRODUCTION_STOCK', 'STOCK_ADJUSTMENT', 'CUSTOMER_RETURN', 'OTHER_ADDITION', 'DAMAGED_STOCK', 'EXPIRED_STOCK', 'WAREHOUSE_TRANSFER') NOT NULL,
    `status` ENUM('DRAFT', 'POSTED', 'REVERSED', 'CANCELLED') NOT NULL DEFAULT 'DRAFT',
    `entry_date` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `warehouse_id` VARCHAR(191) NOT NULL,
    `target_warehouse_id` VARCHAR(191) NULL,
    `supplier_name` VARCHAR(191) NULL,
    `external_reference` VARCHAR(191) NULL,
    `notes` TEXT NULL,
    `idempotency_key` VARCHAR(191) NULL,
    `created_by_id` VARCHAR(191) NULL,
    `posted_by_id` VARCHAR(191) NULL,
    `posted_at` DATETIME(3) NULL,
    `reversed_by_id` VARCHAR(191) NULL,
    `reversed_at` DATETIME(3) NULL,
    `reversal_reason` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `stock_entries_reference_number_key`(`reference_number`),
    UNIQUE INDEX `stock_entries_idempotency_key_key`(`idempotency_key`),
    INDEX `stock_entries_entry_type_status_idx`(`entry_type`, `status`),
    INDEX `stock_entries_entry_date_idx`(`entry_date`),
    INDEX `stock_entries_warehouse_id_idx`(`warehouse_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `stock_entry_items` (
    `id` VARCHAR(191) NOT NULL,
    `stock_entry_id` VARCHAR(191) NOT NULL,
    `variant_id` VARCHAR(191) NOT NULL,
    `adjustment_mode` ENUM('SET_ACTUAL', 'DELTA') NOT NULL DEFAULT 'SET_ACTUAL',
    `entered_quantity` INTEGER NOT NULL,
    `previous_quantity` INTEGER NOT NULL DEFAULT 0,
    `quantity_change` INTEGER NOT NULL DEFAULT 0,
    `new_quantity` INTEGER NOT NULL DEFAULT 0,
    `reason` VARCHAR(191) NULL,
    `notes` TEXT NULL,
    `batch_id` VARCHAR(191) NULL,
    `batch_number` VARCHAR(191) NULL,
    `manufacturing_date` DATETIME(3) NULL,
    `expiry_date` DATETIME(3) NULL,
    `best_before_date` DATETIME(3) NULL,
    `unit_cost` DOUBLE NULL,

    INDEX `stock_entry_items_stock_entry_id_idx`(`stock_entry_id`),
    INDEX `stock_entry_items_variant_id_idx`(`variant_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `stock_counts` (
    `id` VARCHAR(191) NOT NULL,
    `count_number` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `warehouse_id` VARCHAR(191) NOT NULL,
    `category_id` VARCHAR(191) NULL,
    `status` ENUM('DRAFT', 'IN_PROGRESS', 'SUBMITTED', 'APPROVED', 'CANCELLED') NOT NULL DEFAULT 'DRAFT',
    `count_date` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `notes` TEXT NULL,
    `posted_stock_entry_id` VARCHAR(191) NULL,
    `created_by_id` VARCHAR(191) NULL,
    `approved_by_id` VARCHAR(191) NULL,
    `approved_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `stock_counts_count_number_key`(`count_number`),
    INDEX `stock_counts_status_idx`(`status`),
    INDEX `stock_counts_warehouse_id_idx`(`warehouse_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `stock_count_items` (
    `id` VARCHAR(191) NOT NULL,
    `stock_count_id` VARCHAR(191) NOT NULL,
    `variant_id` VARCHAR(191) NOT NULL,
    `batch_id` VARCHAR(191) NULL,
    `system_stock` INTEGER NOT NULL,
    `counted_stock` INTEGER NULL,
    `variance` INTEGER NOT NULL DEFAULT 0,
    `notes` VARCHAR(191) NULL,

    INDEX `stock_count_items_stock_count_id_idx`(`stock_count_id`),
    UNIQUE INDEX `stock_count_items_stock_count_id_variant_id_key`(`stock_count_id`, `variant_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `stock_imports` (
    `id` VARCHAR(191) NOT NULL,
    `file_name` VARCHAR(191) NOT NULL,
    `file_size` INTEGER NOT NULL,
    `file_format` VARCHAR(191) NOT NULL,
    `warehouse_id` VARCHAR(191) NULL,
    `status` ENUM('PENDING', 'PROCESSING', 'COMPLETED', 'PARTIALLY_FAILED', 'FAILED') NOT NULL DEFAULT 'PENDING',
    `total_records` INTEGER NOT NULL DEFAULT 0,
    `success_records` INTEGER NOT NULL DEFAULT 0,
    `failed_records` INTEGER NOT NULL DEFAULT 0,
    `stock_entry_id` VARCHAR(191) NULL,
    `uploaded_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `completed_at` DATETIME(3) NULL,

    INDEX `stock_imports_uploaded_by_id_idx`(`uploaded_by_id`),
    INDEX `stock_imports_status_idx`(`status`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `stock_import_errors` (
    `id` VARCHAR(191) NOT NULL,
    `import_id` VARCHAR(191) NOT NULL,
    `row_number` INTEGER NOT NULL,
    `raw_row_data` JSON NOT NULL,
    `error_code` VARCHAR(191) NOT NULL,
    `error_reason` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `stock_import_errors_import_id_idx`(`import_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateIndex
CREATE INDEX `inventory_movements_warehouse_id_created_at_idx` ON `inventory_movements`(`warehouse_id`, `created_at`);

-- CreateIndex
CREATE INDEX `inventory_movements_batch_id_idx` ON `inventory_movements`(`batch_id`);

-- CreateIndex
CREATE INDEX `inventory_movements_stock_entry_id_idx` ON `inventory_movements`(`stock_entry_id`);

-- CreateIndex
CREATE INDEX `inventory_movements_reference_number_idx` ON `inventory_movements`(`reference_number`);

-- CreateIndex
CREATE INDEX `inventory_movements_movement_type_created_at_idx` ON `inventory_movements`(`movement_type`, `created_at`);

-- CreateIndex
CREATE INDEX `product_variant_inventory_on_hand_stock_idx` ON `product_variant_inventory`(`on_hand_stock`);

-- AddForeignKey
ALTER TABLE `inventory_movements` ADD CONSTRAINT `inventory_movements_warehouse_id_fkey` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `inventory_movements` ADD CONSTRAINT `inventory_movements_batch_id_fkey` FOREIGN KEY (`batch_id`) REFERENCES `stock_batches`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `inventory_movements` ADD CONSTRAINT `inventory_movements_stock_entry_id_fkey` FOREIGN KEY (`stock_entry_id`) REFERENCES `stock_entries`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `inventory_movements` ADD CONSTRAINT `inventory_movements_reversed_movement_id_fkey` FOREIGN KEY (`reversed_movement_id`) REFERENCES `inventory_movements`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `warehouse_stock_balances` ADD CONSTRAINT `warehouse_stock_balances_variant_id_fkey` FOREIGN KEY (`variant_id`) REFERENCES `product_variants`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `warehouse_stock_balances` ADD CONSTRAINT `warehouse_stock_balances_warehouse_id_fkey` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_batches` ADD CONSTRAINT `stock_batches_variant_id_fkey` FOREIGN KEY (`variant_id`) REFERENCES `product_variants`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_batches` ADD CONSTRAINT `stock_batches_warehouse_id_fkey` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_entries` ADD CONSTRAINT `stock_entries_warehouse_id_fkey` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_entries` ADD CONSTRAINT `stock_entries_target_warehouse_id_fkey` FOREIGN KEY (`target_warehouse_id`) REFERENCES `warehouses`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_entries` ADD CONSTRAINT `stock_entries_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_entries` ADD CONSTRAINT `stock_entries_posted_by_id_fkey` FOREIGN KEY (`posted_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_entries` ADD CONSTRAINT `stock_entries_reversed_by_id_fkey` FOREIGN KEY (`reversed_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_entry_items` ADD CONSTRAINT `stock_entry_items_stock_entry_id_fkey` FOREIGN KEY (`stock_entry_id`) REFERENCES `stock_entries`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_entry_items` ADD CONSTRAINT `stock_entry_items_variant_id_fkey` FOREIGN KEY (`variant_id`) REFERENCES `product_variants`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_entry_items` ADD CONSTRAINT `stock_entry_items_batch_id_fkey` FOREIGN KEY (`batch_id`) REFERENCES `stock_batches`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_counts` ADD CONSTRAINT `stock_counts_warehouse_id_fkey` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_counts` ADD CONSTRAINT `stock_counts_category_id_fkey` FOREIGN KEY (`category_id`) REFERENCES `product_categories`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_counts` ADD CONSTRAINT `stock_counts_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_counts` ADD CONSTRAINT `stock_counts_approved_by_id_fkey` FOREIGN KEY (`approved_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_count_items` ADD CONSTRAINT `stock_count_items_stock_count_id_fkey` FOREIGN KEY (`stock_count_id`) REFERENCES `stock_counts`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_count_items` ADD CONSTRAINT `stock_count_items_variant_id_fkey` FOREIGN KEY (`variant_id`) REFERENCES `product_variants`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_count_items` ADD CONSTRAINT `stock_count_items_batch_id_fkey` FOREIGN KEY (`batch_id`) REFERENCES `stock_batches`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_imports` ADD CONSTRAINT `stock_imports_warehouse_id_fkey` FOREIGN KEY (`warehouse_id`) REFERENCES `warehouses`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_imports` ADD CONSTRAINT `stock_imports_uploaded_by_id_fkey` FOREIGN KEY (`uploaded_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `stock_import_errors` ADD CONSTRAINT `stock_import_errors_import_id_fkey` FOREIGN KEY (`import_id`) REFERENCES `stock_imports`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- Backfill existing inventory rows and initialize default warehouse balances
UPDATE `product_variant_inventory`
SET `on_hand_stock` = `available_stock` + `reserved_stock`;

UPDATE `inventory_movements`
SET `new_quantity` = `balance_after`,
    `previous_quantity` = `balance_after` - `quantity`;

INSERT IGNORE INTO `warehouses` (`id`, `code`, `name`, `city`, `state`, `is_default`, `is_active`, `created_at`, `updated_at`)
VALUES (UUID(), 'MAIN', 'Main Warehouse (Delhi)', 'New Delhi', 'Delhi', true, true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3));

INSERT IGNORE INTO `warehouse_stock_balances` (`id`, `variant_id`, `warehouse_id`, `on_hand_quantity`, `reserved_quantity`, `available_quantity`, `damaged_quantity`, `expired_quantity`, `reorder_level`, `updated_at`)
SELECT UUID(), pvi.`variant_id`, w.`id`, pvi.`on_hand_stock`, pvi.`reserved_stock`, pvi.`available_stock`, pvi.`damaged_stock`, pvi.`expired_stock`, pvi.`reorder_level`, CURRENT_TIMESTAMP(3)
FROM `product_variant_inventory` pvi
JOIN `warehouses` w ON w.`code` = 'MAIN';
