-- Industry ↔ Brand junction for industry-wise master data + voice pickers
CREATE TABLE IF NOT EXISTS master.industry_brands (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  industry_id UUID NOT NULL REFERENCES master.industries(id) ON DELETE CASCADE,
  brand_id UUID NOT NULL REFERENCES master.brands(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID NULL,
  UNIQUE (industry_id, brand_id)
);

CREATE INDEX IF NOT EXISTS industry_brands_industry_id_idx ON master.industry_brands(industry_id);
CREATE INDEX IF NOT EXISTS industry_brands_brand_id_idx ON master.industry_brands(brand_id);

-- Backfill from global products that already have industry + brand
INSERT INTO master.industry_brands (industry_id, brand_id)
SELECT DISTINCT gp.industry_id, gp.brand_id
FROM catalog.global_products gp
WHERE gp.industry_id IS NOT NULL
  AND gp.deleted_at IS NULL
ON CONFLICT (industry_id, brand_id) DO NOTHING;

-- Also backfill from categories' industry via products without industry_id set
INSERT INTO master.industry_brands (industry_id, brand_id)
SELECT DISTINCT c.industry_id, gp.brand_id
FROM catalog.global_products gp
JOIN master.categories c ON c.id = gp.category_id
WHERE gp.deleted_at IS NULL
ON CONFLICT (industry_id, brand_id) DO NOTHING;
