-- Sync DB with Prisma schema: categories.industry_id + related columns/tables
-- Run: psql "$DATABASE_URL" -f packages/database/prisma/migrations/manual_industry_categories.sql
-- Or:  pnpm db:migrate-manual

BEGIN;

-- 1) categories.industry_id (backfill from legacy flat category codes)
ALTER TABLE master.categories
  ADD COLUMN IF NOT EXISTS industry_id UUID;

UPDATE master.categories c
SET industry_id = i.id
FROM master.industries i
WHERE c.industry_id IS NULL
  AND c.code IN ('FMCG')
  AND i.code = 'DISTRIBUTOR';

UPDATE master.categories c
SET industry_id = i.id
FROM master.industries i
WHERE c.industry_id IS NULL
  AND c.code IN ('GROCERY')
  AND i.code = 'TRADER';

UPDATE master.categories c
SET industry_id = i.id
FROM master.industries i
WHERE c.industry_id IS NULL
  AND c.code IN ('SEEDS', 'PESTICIDES', 'FERTILIZERS')
  AND i.code = 'AGRICULTURAL_INPUTS';

UPDATE master.categories c
SET industry_id = i.id
FROM master.industries i
WHERE c.industry_id IS NULL
  AND c.code IN ('HARDWARE')
  AND i.code = 'HARDWARE_SANITARY';

UPDATE master.categories c
SET industry_id = p.industry_id
FROM master.categories p
WHERE c.parent_id = p.id
  AND c.industry_id IS NULL
  AND p.industry_id IS NOT NULL;

-- Fallback: assign distributor industry if any row still null (should not happen)
UPDATE master.categories c
SET industry_id = i.id
FROM master.industries i
WHERE c.industry_id IS NULL
  AND i.code = 'DISTRIBUTOR';

ALTER TABLE master.categories
  ALTER COLUMN industry_id SET NOT NULL;

ALTER TABLE master.categories
  DROP CONSTRAINT IF EXISTS categories_code_key;

DROP INDEX IF EXISTS master.categories_code_key;

ALTER TABLE master.categories
  DROP CONSTRAINT IF EXISTS categories_industry_id_fkey;

ALTER TABLE master.categories
  ADD CONSTRAINT categories_industry_id_fkey
  FOREIGN KEY (industry_id) REFERENCES master.industries(id)
  ON UPDATE CASCADE ON DELETE RESTRICT;

CREATE UNIQUE INDEX IF NOT EXISTS categories_industry_id_code_key
  ON master.categories (industry_id, code);

CREATE INDEX IF NOT EXISTS categories_industry_id_idx
  ON master.categories (industry_id);

-- 2) category_attribute_fields
CREATE TABLE IF NOT EXISTS master.category_attribute_fields (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID NOT NULL REFERENCES master.categories(id) ON DELETE CASCADE,
  code VARCHAR(50) NOT NULL,
  name VARCHAR(100) NOT NULL,
  field_type master."IndustryFieldType" NOT NULL,
  options JSONB,
  is_required BOOLEAN NOT NULL DEFAULT false,
  sort_order INTEGER NOT NULL DEFAULT 0,
  status identity."EntityStatus" NOT NULL DEFAULT 'ACTIVE',
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT category_attribute_fields_category_id_code_key UNIQUE (category_id, code)
);

CREATE INDEX IF NOT EXISTS category_attribute_fields_category_id_idx
  ON master.category_attribute_fields (category_id);

-- 3) tenant product extras (Agri / Ecommerce attributes)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'catalog' AND table_name = 'tenant_products'
  ) THEN
    ALTER TABLE catalog.tenant_products
      ADD COLUMN IF NOT EXISTS attributes JSONB;
    ALTER TABLE catalog.tenant_products
      ADD COLUMN IF NOT EXISTS search_aliases TEXT[] NOT NULL DEFAULT '{}';
  END IF;
END $$;

-- 4) boutique / partner custom profile
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'crm' AND table_name = 'business_partners'
  ) THEN
    ALTER TABLE crm.business_partners
      ADD COLUMN IF NOT EXISTS custom_profile JSONB;
  END IF;
END $$;

COMMIT;
