-- Cash deposit / transfer requests (branch cash → bank) with approval
CREATE TABLE IF NOT EXISTS manufacture.cash_transfers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  retail_branch_id UUID NOT NULL REFERENCES manufacture.retail_branches(id),
  transfer_no VARCHAR(50) NOT NULL,
  transfer_date DATE NOT NULL,
  amount DECIMAL(14, 2) NOT NULL,
  from_account VARCHAR(20) NOT NULL DEFAULT 'CASH',
  to_account VARCHAR(20) NOT NULL DEFAULT 'BANK',
  notes TEXT,
  approval_status VARCHAR(30) NOT NULL DEFAULT 'PENDING_APPROVAL',
  approved_by UUID,
  approved_at TIMESTAMPTZ,
  rejected_by UUID,
  rejected_at TIMESTAMPTZ,
  rejection_reason TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, transfer_no)
);

CREATE INDEX IF NOT EXISTS cash_transfers_tenant_branch_date_idx
  ON manufacture.cash_transfers (tenant_id, retail_branch_id, transfer_date);

CREATE INDEX IF NOT EXISTS cash_transfers_tenant_status_idx
  ON manufacture.cash_transfers (tenant_id, approval_status);
