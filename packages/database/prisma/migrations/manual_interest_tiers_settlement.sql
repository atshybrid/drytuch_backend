-- Tiered overdue interest + settlement with waiver + GST on collection

ALTER TABLE manufacture.interest_slabs
  ADD COLUMN IF NOT EXISTS gst_applicable boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS gst_rate_percent numeric(5, 2) NOT NULL DEFAULT 18;

CREATE TABLE IF NOT EXISTS manufacture.interest_slab_tiers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slab_id uuid NOT NULL REFERENCES manufacture.interest_slabs(id) ON DELETE CASCADE,
  name varchar(80) NOT NULL,
  from_days int NOT NULL,
  to_days int,
  annual_rate_percent numeric(6, 2) NOT NULL,
  sort_order int NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS interest_slab_tiers_slab ON manufacture.interest_slab_tiers(slab_id, sort_order);

CREATE TABLE IF NOT EXISTS manufacture.interest_settlements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  partner_id uuid NOT NULL,
  slab_id uuid REFERENCES manufacture.interest_slabs(id),
  receipt_no varchar(50),
  interest_before numeric(14, 2) NOT NULL,
  interest_collected numeric(14, 2) NOT NULL,
  interest_waived numeric(14, 2) NOT NULL DEFAULT 0,
  gst_rate_percent numeric(5, 2) NOT NULL DEFAULT 0,
  gst_amount numeric(14, 2) NOT NULL DEFAULT 0,
  total_collected numeric(14, 2) NOT NULL,
  payment_mode varchar(20),
  transaction_ref varchar(120),
  trust_points_awarded int NOT NULL DEFAULT 0,
  notes text,
  settled_at timestamptz NOT NULL DEFAULT now(),
  settled_by uuid
);

CREATE INDEX IF NOT EXISTS interest_settlements_partner
  ON manufacture.interest_settlements(tenant_id, partner_id, settled_at DESC);

ALTER TYPE manufacture."ManufactureLedgerEntryType" ADD VALUE IF NOT EXISTS 'INTEREST_RECEIPT';
ALTER TYPE manufacture."ManufactureLedgerEntryType" ADD VALUE IF NOT EXISTS 'INTEREST_GST';

-- Default tier examples for existing slabs (30-90 @ 18%, 91-180 @ 24%)
INSERT INTO manufacture.interest_slab_tiers (slab_id, name, from_days, to_days, annual_rate_percent, sort_order)
SELECT s.id, v.name, v.from_days, v.to_days, v.rate, v.sort_order
FROM manufacture.interest_slabs s
CROSS JOIN (VALUES
  ('30–90 days overdue', 30, 90, 18.00, 1),
  ('91–180 days overdue', 91, 180, 24.00, 2),
  ('181+ days overdue', 181, NULL, 24.00, 3)
) AS v(name, from_days, to_days, rate, sort_order)
WHERE NOT EXISTS (
  SELECT 1 FROM manufacture.interest_slab_tiers t WHERE t.slab_id = s.id
);
