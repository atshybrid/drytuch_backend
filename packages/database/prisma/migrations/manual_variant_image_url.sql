-- Variant-level product image (finished goods / stock transfer display)
ALTER TABLE catalog.tenant_product_variants
  ADD COLUMN IF NOT EXISTS image_url VARCHAR(500);
