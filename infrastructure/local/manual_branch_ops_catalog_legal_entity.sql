ALTER TABLE manufacture.branch_ops_catalog
  ADD COLUMN IF NOT EXISTS legal_entity_id uuid;

CREATE INDEX IF NOT EXISTS branch_ops_catalog_tenant_legal_entity_idx
  ON manufacture.branch_ops_catalog (tenant_id, legal_entity_id);
