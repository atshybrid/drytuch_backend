-- Link free SKU on BUY_X_GET_Y schemes (buy variant_id + free_variant_id)
-- Run: psql "$DATABASE_URL" -f packages/database/prisma/migrations/manual_scheme_free_variant.sql

ALTER TABLE manufacture.sales_schemes
  ADD COLUMN IF NOT EXISTS free_variant_id uuid;

CREATE INDEX IF NOT EXISTS sales_schemes_free_variant ON manufacture.sales_schemes(tenant_id, free_variant_id);
