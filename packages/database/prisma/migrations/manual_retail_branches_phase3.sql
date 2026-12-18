-- Phase 3: Retail branches — payroll push, TDS on commission, partner PAN, compliance links

ALTER TABLE manufacture.retail_branches
  ADD COLUMN IF NOT EXISTS partner_pan VARCHAR(10),
  ADD COLUMN IF NOT EXISTS commission_tds_pct DECIMAL(5, 2) NOT NULL DEFAULT 10;

ALTER TABLE manufacture.retail_branch_incentive_runs
  ADD COLUMN IF NOT EXISTS payroll_run_id UUID REFERENCES manufacture.payroll_runs(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS pushed_to_payroll_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS retail_branch_incentive_runs_payroll_idx
  ON manufacture.retail_branch_incentive_runs (tenant_id, payroll_run_id);

ALTER TABLE manufacture.retail_branch_commission_statements
  ADD COLUMN IF NOT EXISTS tds_rate_pct DECIMAL(5, 2) NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS tds_amount DECIMAL(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS net_payable DECIMAL(14, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS partner_pan VARCHAR(10),
  ADD COLUMN IF NOT EXISTS status VARCHAR(20) NOT NULL DEFAULT 'DRAFT';
