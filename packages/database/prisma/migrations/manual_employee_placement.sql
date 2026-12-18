-- Employee work placement + GST company scope (manufacture.employees)
ALTER TABLE manufacture.employees
  ADD COLUMN IF NOT EXISTS legal_entity_id UUID,
  ADD COLUMN IF NOT EXISTS work_placement VARCHAR(32);

CREATE INDEX IF NOT EXISTS employees_tenant_legal_entity_idx
  ON manufacture.employees (tenant_id, legal_entity_id);

CREATE INDEX IF NOT EXISTS employees_tenant_work_placement_idx
  ON manufacture.employees (tenant_id, work_placement);
