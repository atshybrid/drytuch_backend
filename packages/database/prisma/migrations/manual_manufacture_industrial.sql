-- Manufacture industrial Phase 2 — company GST, waste, costing
DO $$ BEGIN
  ALTER TYPE inventory."StockEntryType" ADD VALUE IF NOT EXISTS 'WASTE';
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TYPE manufacture."ManufactureWasteType" AS ENUM (
  'PROCESS_LOSS', 'SCRAP', 'REWORK', 'SPOILAGE', 'EXPIRED'
);

ALTER TABLE manufacture.settings
  ADD COLUMN IF NOT EXISTS legal_name VARCHAR(255),
  ADD COLUMN IF NOT EXISTS gstin VARCHAR(20),
  ADD COLUMN IF NOT EXISTS pan VARCHAR(15),
  ADD COLUMN IF NOT EXISTS address TEXT,
  ADD COLUMN IF NOT EXISTS city VARCHAR(100),
  ADD COLUMN IF NOT EXISTS state VARCHAR(100),
  ADD COLUMN IF NOT EXISTS pincode VARCHAR(12),
  ADD COLUMN IF NOT EXISTS state_code VARCHAR(5),
  ADD COLUMN IF NOT EXISTS default_gst_percent DECIMAL(5,2) NOT NULL DEFAULT 18,
  ADD COLUMN IF NOT EXISTS bank_name VARCHAR(120),
  ADD COLUMN IF NOT EXISTS bank_account VARCHAR(40),
  ADD COLUMN IF NOT EXISTS bank_ifsc VARCHAR(20),
  ADD COLUMN IF NOT EXISTS invoice_prefix VARCHAR(20) DEFAULT 'INV';

ALTER TABLE manufacture.work_orders
  ADD COLUMN IF NOT EXISTS material_cost DECIMAL(14,2),
  ADD COLUMN IF NOT EXISTS fg_unit_cost DECIMAL(14,4),
  ADD COLUMN IF NOT EXISTS waste_qty_total DECIMAL(14,4) NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS manufacture.waste_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  work_order_id UUID REFERENCES manufacture.work_orders(id),
  product_id UUID NOT NULL,
  variant_id UUID,
  warehouse_id UUID NOT NULL,
  waste_type manufacture."ManufactureWasteType" NOT NULL,
  quantity DECIMAL(14, 4) NOT NULL,
  unit_cost DECIMAL(14, 4),
  reason TEXT,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID
);

CREATE INDEX IF NOT EXISTS manufacture_waste_tenant_date_idx
  ON manufacture.waste_entries (tenant_id, recorded_at);

CREATE INDEX IF NOT EXISTS manufacture_waste_wo_idx
  ON manufacture.waste_entries (work_order_id);
