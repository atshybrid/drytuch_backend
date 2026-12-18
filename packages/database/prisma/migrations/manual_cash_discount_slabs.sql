-- Early payment cash discount (GST: reduces taxable value + tax on tax invoice)
ALTER TABLE manufacture.settings
  ALTER COLUMN finance_config SET DEFAULT '{}'::jsonb;

CREATE TABLE IF NOT EXISTS manufacture.cash_discount_slabs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  name varchar(80) NOT NULL,
  max_days int NOT NULL,
  discount_percent numeric(6, 2) NOT NULL DEFAULT 0,
  sort_order int NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS cash_discount_slabs_tenant ON manufacture.cash_discount_slabs(tenant_id, is_active);

ALTER TABLE manufacture.supply_bills
  ADD COLUMN IF NOT EXISTS cash_discount_percent numeric(6, 2),
  ADD COLUMN IF NOT EXISTS cash_discount_taxable numeric(14, 2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cash_discount_tax numeric(14, 2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cash_discount_total numeric(14, 2) DEFAULT 0,
  ADD COLUMN IF NOT EXISTS invoice_subtotal numeric(14, 2),
  ADD COLUMN IF NOT EXISTS invoice_tax_amount numeric(14, 2),
  ADD COLUMN IF NOT EXISTS invoice_grand_total numeric(14, 2),
  ADD COLUMN IF NOT EXISTS cash_discount_applied_at timestamptz;

ALTER TYPE manufacture."ManufactureLedgerEntryType" ADD VALUE IF NOT EXISTS 'CASH_DISCOUNT';

-- Default slabs per tenant (7d/3%, 15d/2%, 30d/1%, 90d/0.5%)
INSERT INTO manufacture.cash_discount_slabs (tenant_id, name, max_days, discount_percent, sort_order)
SELECT s.tenant_id, v.name, v.max_days, v.discount_percent, v.sort_order
FROM manufacture.settings s
CROSS JOIN (VALUES
  ('Within 7 days', 7, 3.00, 1),
  ('Within 15 days', 15, 2.00, 2),
  ('Within 30 days', 30, 1.00, 3),
  ('Within 90 days', 90, 0.50, 4)
) AS v(name, max_days, discount_percent, sort_order)
WHERE NOT EXISTS (
  SELECT 1 FROM manufacture.cash_discount_slabs c WHERE c.tenant_id = s.tenant_id
);
