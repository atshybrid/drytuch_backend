-- Free qty schemes (buy X get Y free) — separate from commercial reward sales_schemes
-- Run: psql "$DATABASE_URL" -f packages/database/prisma/migrations/manual_free_item_schemes.sql

DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureFreeItemGrantType" AS ENUM (
    'SAME_AS_BOUGHT',
    'OTHER_PRODUCT',
    'SPECIFIC_VARIANT'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS manufacture.free_item_schemes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  name varchar(120) NOT NULL,
  buy_tenant_product_id uuid,
  buy_variant_id uuid,
  free_grant_type manufacture."ManufactureFreeItemGrantType" NOT NULL DEFAULT 'SAME_AS_BOUGHT',
  free_tenant_product_id uuid,
  free_variant_id uuid,
  buy_qty numeric(14,4) NOT NULL DEFAULT 1,
  free_qty numeric(14,4) NOT NULL DEFAULT 1,
  partner_kinds varchar(80)[] NOT NULL DEFAULT '{}',
  valid_from date,
  valid_to date,
  is_active boolean NOT NULL DEFAULT true,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT free_item_schemes_buy_scope_chk CHECK (
    buy_tenant_product_id IS NOT NULL OR buy_variant_id IS NOT NULL
  )
);
CREATE INDEX IF NOT EXISTS free_item_schemes_tenant ON manufacture.free_item_schemes(tenant_id, is_active);

ALTER TABLE manufacture.supply_bill_lines
  ADD COLUMN IF NOT EXISTS free_item_scheme_id uuid;

-- Migrate legacy BUY_X_GET_Y rows from sales_schemes
INSERT INTO manufacture.free_item_schemes (
  tenant_id,
  name,
  buy_variant_id,
  buy_tenant_product_id,
  free_grant_type,
  free_tenant_product_id,
  free_variant_id,
  buy_qty,
  free_qty,
  partner_kinds,
  valid_from,
  valid_to,
  is_active,
  notes,
  created_at,
  updated_at
)
SELECT
  s.tenant_id,
  s.name,
  s.variant_id,
  v.tenant_product_id,
  CASE
    WHEN s.free_variant_id IS NULL OR s.free_variant_id = s.variant_id THEN 'SAME_AS_BOUGHT'::manufacture."ManufactureFreeItemGrantType"
    WHEN fv.tenant_product_id IS NOT NULL AND fv.tenant_product_id <> COALESCE(v.tenant_product_id, fv.tenant_product_id) THEN 'OTHER_PRODUCT'::manufacture."ManufactureFreeItemGrantType"
    ELSE 'SPECIFIC_VARIANT'::manufacture."ManufactureFreeItemGrantType"
  END,
  CASE
    WHEN s.free_variant_id IS NULL OR s.free_variant_id = s.variant_id THEN NULL
    WHEN fv.tenant_product_id IS NOT NULL AND fv.tenant_product_id <> COALESCE(v.tenant_product_id, fv.tenant_product_id) THEN fv.tenant_product_id
    ELSE NULL
  END,
  CASE
    WHEN s.free_variant_id IS NULL OR s.free_variant_id = s.variant_id THEN NULL
    ELSE s.free_variant_id
  END,
  COALESCE(s.buy_qty, 1),
  COALESCE(s.free_qty, 1),
  s.partner_kinds,
  s.valid_from,
  s.valid_to,
  s.is_active,
  s.notes,
  s.created_at,
  s.updated_at
FROM manufacture.sales_schemes s
LEFT JOIN catalog.tenant_product_variants v ON v.id = s.variant_id
LEFT JOIN catalog.tenant_product_variants fv ON fv.id = s.free_variant_id
WHERE s.scheme_type = 'BUY_X_GET_Y'
  AND NOT EXISTS (
    SELECT 1 FROM manufacture.free_item_schemes f
    WHERE f.tenant_id = s.tenant_id AND f.name = s.name AND f.buy_variant_id IS NOT DISTINCT FROM s.variant_id
  );
