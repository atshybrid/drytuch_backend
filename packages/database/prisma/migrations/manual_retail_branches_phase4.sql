-- Phase 4: Retail branches — day close (moving stall), branch expenses, dashboard support

DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureRetailDayCloseStatus" AS ENUM ('OPEN', 'CLOSED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS manufacture.retail_branch_day_closes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  retail_branch_id UUID NOT NULL REFERENCES manufacture.retail_branches(id) ON DELETE CASCADE,
  close_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status manufacture."ManufactureRetailDayCloseStatus" NOT NULL DEFAULT 'OPEN',
  bill_count INT NOT NULL DEFAULT 0,
  sales_total DECIMAL(14, 2) NOT NULL DEFAULT 0,
  tax_total DECIMAL(14, 2) NOT NULL DEFAULT 0,
  stock_sku_count INT NOT NULL DEFAULT 0,
  stock_qty DECIMAL(14, 4) NOT NULL DEFAULT 0,
  stock_value DECIMAL(14, 2) NOT NULL DEFAULT 0,
  return_transfer_id UUID,
  notes TEXT,
  closed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID
);

CREATE UNIQUE INDEX IF NOT EXISTS retail_branch_day_closes_date_uidx
  ON manufacture.retail_branch_day_closes (tenant_id, retail_branch_id, close_date);

CREATE INDEX IF NOT EXISTS retail_branch_day_closes_branch_idx
  ON manufacture.retail_branch_day_closes (tenant_id, retail_branch_id, close_date DESC);

ALTER TABLE manufacture.expenses
  ADD COLUMN IF NOT EXISTS retail_branch_id UUID REFERENCES manufacture.retail_branches(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS expenses_retail_branch_idx
  ON manufacture.expenses (tenant_id, retail_branch_id, expense_date);
