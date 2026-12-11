ALTER TABLE `products`
  ADD COLUMN `is_archived` BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX `products_is_archived_idx` ON `products`(`is_archived`);
