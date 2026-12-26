CREATE TABLE `influencers` (
    `id` VARCHAR(191) NOT NULL,
    `influencer_id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `instagram_username` VARCHAR(191) NULL,
    `instagram_profile_url` VARCHAR(500) NULL,
    `other_social_profile_url` VARCHAR(500) NULL,
    `contact_person` VARCHAR(191) NULL,
    `mobile_number` VARCHAR(191) NULL,
    `email` VARCHAR(191) NULL,
    `city` VARCHAR(191) NULL,
    `state` VARCHAR(191) NULL,
    `category` ENUM('FOOD_BLOGGER', 'FOOD_INFLUENCER', 'LIFESTYLE_INFLUENCER', 'RECIPE_CREATOR', 'MICRO_INFLUENCER', 'OTHER') NOT NULL,
    `follower_count` INTEGER NOT NULL DEFAULT 0,
    `preferred_contact_method` ENUM('PHONE', 'EMAIL', 'INSTAGRAM', 'WHATSAPP', 'OTHER') NULL,
    `notes` TEXT NULL,
    `status` ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',
    `deleted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `influencers_influencer_id_key`(`influencer_id`),
    UNIQUE INDEX `influencers_instagram_username_key`(`instagram_username`),
    INDEX `influencers_category_idx`(`category`),
    INDEX `influencers_status_idx`(`status`),
    INDEX `influencers_city_idx`(`city`),
    INDEX `influencers_state_idx`(`state`),
    INDEX `influencers_deleted_at_idx`(`deleted_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `influencer_payments` (
    `id` VARCHAR(191) NOT NULL,
    `influencer_id` VARCHAR(191) NOT NULL,
    `expense_id` VARCHAR(191) NOT NULL,
    `idempotency_key` VARCHAR(191) NOT NULL,
    `payment_date` DATETIME(3) NOT NULL,
    `amount` DECIMAL(18, 2) NOT NULL,
    `payment_method` ENUM('CASH', 'UPI', 'BANK_TRANSFER', 'CARD', 'COD', 'PAYMENT_GATEWAY', 'CREDIT', 'OTHER') NOT NULL,
    `reference_number` VARCHAR(191) NULL,
    `purpose` ENUM('PAID_PROMOTION', 'INSTAGRAM_REEL', 'INSTAGRAM_STORY', 'PRODUCT_REVIEW', 'CONTENT_CREATION', 'COLLABORATION', 'OTHER') NOT NULL,
    `campaign_name` VARCHAR(191) NULL,
    `notes` TEXT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `influencer_payments_expense_id_key`(`expense_id`),
    UNIQUE INDEX `influencer_payments_idempotency_key_key`(`idempotency_key`),
    INDEX `influencer_payments_influencer_id_payment_date_idx`(`influencer_id`, `payment_date`),
    INDEX `influencer_payments_payment_date_idx`(`payment_date`),
    PRIMARY KEY (`id`),
    CONSTRAINT `influencer_payments_influencer_id_fkey`
      FOREIGN KEY (`influencer_id`) REFERENCES `influencers`(`id`)
      ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT `influencer_payments_expense_id_fkey`
      FOREIGN KEY (`expense_id`) REFERENCES `expenses`(`id`)
      ON DELETE RESTRICT ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

INSERT IGNORE INTO `expense_categories` (`id`, `name`, `code`, `description`, `is_active`, `created_at`, `updated_at`)
VALUES (UUID(), 'Influencer Expense', 'INFLUENCER_EXPENSE', 'Payments made to influencers and creators', true, CURRENT_TIMESTAMP(3), CURRENT_TIMESTAMP(3));
