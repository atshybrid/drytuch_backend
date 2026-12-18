-- Complete ecommerce tenant settings: Google Shopping + SEO reach + simple D2C warehouse
ALTER TABLE ecommerce.store_settings
  ADD COLUMN IF NOT EXISTS sales_channel VARCHAR(20) NOT NULL DEFAULT 'HYBRID',
  ADD COLUMN IF NOT EXISTS ecommerce_warehouse_id UUID NULL,
  ADD COLUMN IF NOT EXISTS brand_name VARCHAR(255) NULL,
  ADD COLUMN IF NOT EXISTS google_shopping_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS google_merchant_id VARCHAR(100) NULL,
  ADD COLUMN IF NOT EXISTS google_site_verification VARCHAR(255) NULL,
  ADD COLUMN IF NOT EXISTS google_analytics_id VARCHAR(50) NULL;

CREATE INDEX IF NOT EXISTS store_settings_ecommerce_warehouse_id_idx
  ON ecommerce.store_settings(ecommerce_warehouse_id);

ALTER TABLE ecommerce.store_products
  ADD COLUMN IF NOT EXISTS brand VARCHAR(100) NULL,
  ADD COLUMN IF NOT EXISTS gtin VARCHAR(50) NULL,
  ADD COLUMN IF NOT EXISTS mpn VARCHAR(100) NULL,
  ADD COLUMN IF NOT EXISTS google_product_category VARCHAR(255) NULL;
