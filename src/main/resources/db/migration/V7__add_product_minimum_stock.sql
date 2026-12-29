ALTER TABLE products
    ADD COLUMN minimum_stock INT NOT NULL DEFAULT 0,
    ADD CONSTRAINT chk_products_minimum_stock CHECK (minimum_stock >= 0);
