-- Additive: per-tenant storefront theme selection (safe to re-run; no data loss).
ALTER TABLE ecommerce.store_settings ADD COLUMN IF NOT EXISTS theme_key VARCHAR(40);
ALTER TABLE ecommerce.store_settings ADD COLUMN IF NOT EXISTS business_type VARCHAR(40);
ALTER TABLE ecommerce.store_settings ADD COLUMN IF NOT EXISTS theme_config JSONB;
