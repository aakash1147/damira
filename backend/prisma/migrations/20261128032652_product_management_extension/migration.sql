ALTER TABLE `products`
  ADD COLUMN `slug` VARCHAR(191) NULL,
  ADD COLUMN `packer_name` VARCHAR(191) NULL,
  ADD COLUMN `packer_address` VARCHAR(191) NULL,
  ADD COLUMN `batch_tracking_enabled` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `manufacturing_date_tracking` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `expiry_date_tracking` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `best_before_information` VARCHAR(191) NULL;

CREATE UNIQUE INDEX `products_slug_key` ON `products`(`slug`);

ALTER TABLE `product_variants`
  ADD COLUMN `net_quantity` DOUBLE NULL,
  ADD COLUMN `quantity_unit` VARCHAR(191) NOT NULL DEFAULT 'g',
  ADD COLUMN `tax_inclusive` BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN `wholesale_price` DOUBLE NOT NULL DEFAULT 0,
  ADD COLUMN `minimum_bulk_quantity` INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN `manufacturing_cost` DOUBLE NOT NULL DEFAULT 0,
  ADD COLUMN `label_cost` DOUBLE NOT NULL DEFAULT 0,
  ADD COLUMN `other_costs` DOUBLE NOT NULL DEFAULT 0,
  ADD COLUMN `discount` DOUBLE NOT NULL DEFAULT 0,
  ADD COLUMN `opening_stock` INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN `reorder_level` INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN `warehouse_location` VARCHAR(191) NULL,
  ADD COLUMN `stock_tracking_enabled` BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE `product_variant_inventory` (
    `id` VARCHAR(191) NOT NULL,
    `variant_id` VARCHAR(191) NOT NULL,
    `available_stock` INTEGER NOT NULL DEFAULT 0,
    `reserved_stock` INTEGER NOT NULL DEFAULT 0,
    `damaged_stock` INTEGER NOT NULL DEFAULT 0,
    `reorder_level` INTEGER NOT NULL DEFAULT 0,
    `warehouse_location` VARCHAR(191) NULL,
    `stock_tracking_enabled` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `product_variant_inventory_variant_id_key`(`variant_id`),
    INDEX `product_variant_inventory_available_stock_idx`(`available_stock`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `inventory_movements` (
    `id` VARCHAR(191) NOT NULL,
    `variant_id` VARCHAR(191) NOT NULL,
    `movement_type` ENUM('OPENING_STOCK', 'PURCHASE', 'SALE', 'SALE_REVERSAL', 'ADJUSTMENT', 'DAMAGE', 'TRANSFER') NOT NULL,
    `quantity` INTEGER NOT NULL,
    `balance_after` INTEGER NOT NULL,
    `reference_type` VARCHAR(191) NULL,
    `reference_id` VARCHAR(191) NULL,
    `reason` VARCHAR(191) NULL,
    `created_by_id` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `inventory_movements_variant_id_created_at_idx`(`variant_id`, `created_at`),
    INDEX `inventory_movements_reference_type_reference_id_idx`(`reference_type`, `reference_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `product_channel_listings` (
    `id` VARCHAR(191) NOT NULL,
    `product_id` VARCHAR(191) NOT NULL,
    `variant_id` VARCHAR(191) NOT NULL,
    `channel` VARCHAR(191) NOT NULL,
    `external_product_id` VARCHAR(191) NULL,
    `external_sku` VARCHAR(191) NULL,
    `selling_price` DOUBLE NULL,
    `listing_status` VARCHAR(191) NOT NULL DEFAULT 'MANUAL',
    `channel_title` VARCHAR(191) NULL,
    `channel_description` VARCHAR(191) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `product_channel_listings_variant_id_channel_key`(`variant_id`, `channel`),
    INDEX `product_channel_listings_product_id_idx`(`product_id`),
    INDEX `product_channel_listings_channel_idx`(`channel`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `product_variant_inventory`
  ADD CONSTRAINT `product_variant_inventory_variant_id_fkey`
  FOREIGN KEY (`variant_id`) REFERENCES `product_variants`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE `inventory_movements`
  ADD CONSTRAINT `inventory_movements_variant_id_fkey`
  FOREIGN KEY (`variant_id`) REFERENCES `product_variants`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
  ADD CONSTRAINT `inventory_movements_created_by_id_fkey`
  FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE `product_channel_listings`
  ADD CONSTRAINT `product_channel_listings_product_id_fkey`
  FOREIGN KEY (`product_id`) REFERENCES `products`(`id`) ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT `product_channel_listings_variant_id_fkey`
  FOREIGN KEY (`variant_id`) REFERENCES `product_variants`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
