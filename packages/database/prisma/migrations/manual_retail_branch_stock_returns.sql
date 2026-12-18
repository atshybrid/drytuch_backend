-- Branch stock returns (outlet → company depot, approval workflow)
CREATE TABLE IF NOT EXISTS manufacture.retail_branch_stock_returns (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  retail_branch_id UUID NOT NULL REFERENCES manufacture.retail_branches(id) ON DELETE CASCADE,
  return_no VARCHAR(30) NOT NULL,
  status manufacture."ManufactureRetailStockRequestStatus" NOT NULL DEFAULT 'PENDING',
  lines JSONB NOT NULL DEFAULT '[]',
  notes TEXT,
  stock_transfer_id UUID,
  valuation_total NUMERIC(14, 2),
  requested_by UUID,
  approved_by UUID,
  approved_at TIMESTAMPTZ,
  rejected_reason TEXT,
  received_at TIMESTAMPTZ,
  received_by UUID,
  receive_snapshot JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS retail_branch_stock_returns_no_uidx
  ON manufacture.retail_branch_stock_returns (tenant_id, return_no);

CREATE INDEX IF NOT EXISTS retail_branch_stock_returns_branch_idx
  ON manufacture.retail_branch_stock_returns (tenant_id, retail_branch_id, created_at DESC);

CREATE INDEX IF NOT EXISTS retail_branch_stock_returns_status_idx
  ON manufacture.retail_branch_stock_returns (tenant_id, status, created_at DESC);
