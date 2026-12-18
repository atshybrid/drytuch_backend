-- BOM per finished-good variation (250g / 500g etc.)
ALTER TABLE manufacture.boms
  ADD COLUMN IF NOT EXISTS finished_variant_id UUID NULL;

-- Backfill existing BOMs with the first active variant of each FG product
UPDATE manufacture.boms b
SET finished_variant_id = sub.variant_id
FROM (
  SELECT DISTINCT ON (b2.id)
    b2.id AS bom_id,
    v.id AS variant_id
  FROM manufacture.boms b2
  JOIN catalog.tenant_product_variants v
    ON v.tenant_product_id = b2.finished_product_id
   AND v.deleted_at IS NULL
   AND v.is_active = true
  WHERE b2.finished_variant_id IS NULL
  ORDER BY b2.id, v.created_at ASC
) sub
WHERE b.id = sub.bom_id
  AND b.finished_variant_id IS NULL;

ALTER TABLE manufacture.boms
  DROP CONSTRAINT IF EXISTS boms_tenant_id_finished_product_id_version_key;

CREATE UNIQUE INDEX IF NOT EXISTS boms_tenant_finished_variant_version_key
  ON manufacture.boms (tenant_id, finished_variant_id, version)
  WHERE finished_variant_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS boms_tenant_finished_variant_idx
  ON manufacture.boms (tenant_id, finished_variant_id);
