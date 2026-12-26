CREATE TABLE `expense_categories` (
    `id` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `code` VARCHAR(191) NOT NULL,
    `description` VARCHAR(191) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `expense_categories_name_key`(`name`),
    UNIQUE INDEX `expense_categories_code_key`(`code`),
    INDEX `expense_categories_is_active_idx`(`is_active`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `recurring_expenses` (
    `id` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `category_id` VARCHAR(191) NOT NULL,
    `amount` DECIMAL(18,2) NOT NULL,
    `payment_method` ENUM('CASH','UPI','BANK_TRANSFER','CARD','COD','PAYMENT_GATEWAY','CREDIT','OTHER') NOT NULL,
    `frequency` ENUM('DAILY','WEEKLY','MONTHLY','QUARTERLY','YEARLY') NOT NULL,
    `start_date` DATETIME(3) NOT NULL,
    `next_due_date` DATETIME(3) NOT NULL,
    `end_date` DATETIME(3) NULL,
    `notes` VARCHAR(191) NULL,
    `is_active` BOOLEAN NOT NULL DEFAULT true,
    `created_by_id` VARCHAR(191) NOT NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    INDEX `recurring_expenses_category_id_idx`(`category_id`),
    INDEX `recurring_expenses_next_due_date_idx`(`next_due_date`),
    INDEX `recurring_expenses_is_active_idx`(`is_active`),
    INDEX `recurring_expenses_created_by_id_idx`(`created_by_id`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE TABLE `expenses` (
    `id` VARCHAR(191) NOT NULL,
    `expense_number` VARCHAR(191) NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `category_id` VARCHAR(191) NOT NULL,
    `amount` DECIMAL(18,2) NOT NULL,
    `expense_date` DATETIME(3) NOT NULL,
    `payment_method` ENUM('CASH','UPI','BANK_TRANSFER','CARD','COD','PAYMENT_GATEWAY','CREDIT','OTHER') NOT NULL,
    `notes` VARCHAR(191) NULL,
    `attachment_path` VARCHAR(191) NULL,
    `attachment_name` VARCHAR(191) NULL,
    `attachment_mime_type` VARCHAR(191) NULL,
    `attachment_size` INTEGER NULL,
    `recurring_expense_id` VARCHAR(191) NULL,
    `is_confirmed` BOOLEAN NOT NULL DEFAULT true,
    `confirmed_at` DATETIME(3) NULL,
    `confirmed_by_id` VARCHAR(191) NULL,
    `created_by_id` VARCHAR(191) NOT NULL,
    `deleted_at` DATETIME(3) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updated_at` DATETIME(3) NOT NULL,

    UNIQUE INDEX `expenses_expense_number_key`(`expense_number`),
    INDEX `expenses_category_id_idx`(`category_id`),
    INDEX `expenses_expense_date_idx`(`expense_date`),
    INDEX `expenses_payment_method_idx`(`payment_method`),
    INDEX `expenses_recurring_expense_id_idx`(`recurring_expense_id`),
    INDEX `expenses_created_by_id_idx`(`created_by_id`),
    INDEX `expenses_deleted_at_idx`(`deleted_at`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

ALTER TABLE `recurring_expenses`
    ADD CONSTRAINT `recurring_expenses_category_id_fkey` FOREIGN KEY (`category_id`) REFERENCES `expense_categories`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT `recurring_expenses_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE `expenses`
    ADD CONSTRAINT `expenses_category_id_fkey` FOREIGN KEY (`category_id`) REFERENCES `expense_categories`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT `expenses_recurring_expense_id_fkey` FOREIGN KEY (`recurring_expense_id`) REFERENCES `recurring_expenses`(`id`) ON DELETE SET NULL ON UPDATE CASCADE,
    ADD CONSTRAINT `expenses_created_by_id_fkey` FOREIGN KEY (`created_by_id`) REFERENCES `users`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE,
    ADD CONSTRAINT `expenses_confirmed_by_id_fkey` FOREIGN KEY (`confirmed_by_id`) REFERENCES `users`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;
