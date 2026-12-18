-- Link cash discount slabs to payment plans (interest_slabs = one plan per distributor scheme)
ALTER TABLE manufacture.cash_discount_slabs
  ADD COLUMN IF NOT EXISTS plan_id uuid REFERENCES manufacture.interest_slabs(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS cash_discount_slabs_plan ON manufacture.cash_discount_slabs(tenant_id, plan_id);

-- Attach legacy tenant-wide slabs to the default payment plan
UPDATE manufacture.cash_discount_slabs cds
SET plan_id = d.id
FROM manufacture.interest_slabs d
WHERE cds.plan_id IS NULL
  AND cds.tenant_id = d.tenant_id
  AND d.is_default = true;
