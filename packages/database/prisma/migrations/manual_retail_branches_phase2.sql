-- Phase 2: Retail branches — incentives, stock audit, damage deductions, channel partner commission

ALTER TABLE manufacture.retail_branches
  ADD COLUMN IF NOT EXISTS incentive_config JSONB NOT NULL DEFAULT '{
    "salesPercent": 0,
    "itemRules": [],
    "split": {"manager": 60, "sales": 30, "assistant": 10},
    "eligibleMode": "ALL",
    "eligibleEmployeeIds": [],
    "damageDeductionTarget": "BRANCH_POOL"
  }',
  ADD COLUMN IF NOT EXISTS commission_pct DECIMAL(5, 2);

ALTER TABLE manufacture.retail_branch_staff
  ADD COLUMN IF NOT EXISTS agreement_doc_url VARCHAR(500);

DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureRetailIncentiveRunStatus" AS ENUM ('DRAFT', 'FINALIZED', 'PAID');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureRetailAuditStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureRetailAuditVarianceType" AS ENUM ('SHORTAGE', 'DAMAGE', 'EXPIRY', 'OVERAGE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureRetailDamageDeductionTarget" AS ENUM ('EMPLOYEE', 'ROLE_POOL', 'BRANCH_POOL');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS manufacture.retail_branch_incentive_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  retail_branch_id UUID NOT NULL REFERENCES manufacture.retail_branches(id) ON DELETE CASCADE,
  period_month DATE NOT NULL,
  status manufacture."ManufactureRetailIncentiveRunStatus" NOT NULL DEFAULT 'DRAFT',
  total_sales DECIMAL(14, 2) NOT NULL DEFAULT 0,
  sales_incentive DECIMAL(14, 2) NOT NULL DEFAULT 0,
  item_incentive DECIMAL(14, 2) NOT NULL DEFAULT 0,
  gross_incentive DECIMAL(14, 2) NOT NULL DEFAULT 0,
  total_deductions DECIMAL(14, 2) NOT NULL DEFAULT 0,
  net_incentive DECIMAL(14, 2) NOT NULL DEFAULT 0,
  notes TEXT,
  finalized_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID
);

CREATE UNIQUE INDEX IF NOT EXISTS retail_branch_incentive_runs_month_uidx
  ON manufacture.retail_branch_incentive_runs (tenant_id, retail_branch_id, period_month);

CREATE TABLE IF NOT EXISTS manufacture.retail_branch_incentive_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  run_id UUID NOT NULL REFERENCES manufacture.retail_branch_incentive_runs(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES manufacture.employees(id) ON DELETE CASCADE,
  staff_role manufacture."ManufactureRetailBranchStaffRole" NOT NULL,
  sales_incentive DECIMAL(14, 2) NOT NULL DEFAULT 0,
  item_incentive DECIMAL(14, 2) NOT NULL DEFAULT 0,
  gross_incentive DECIMAL(14, 2) NOT NULL DEFAULT 0,
  deduction_amount DECIMAL(14, 2) NOT NULL DEFAULT 0,
  net_incentive DECIMAL(14, 2) NOT NULL DEFAULT 0,
  breakdown JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS retail_branch_incentive_lines_run_idx
  ON manufacture.retail_branch_incentive_lines (tenant_id, run_id);

CREATE TABLE IF NOT EXISTS manufacture.retail_branch_stock_audits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  retail_branch_id UUID NOT NULL REFERENCES manufacture.retail_branches(id) ON DELETE CASCADE,
  warehouse_id UUID NOT NULL,
  auditor_employee_id UUID NOT NULL REFERENCES manufacture.employees(id),
  audit_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status manufacture."ManufactureRetailAuditStatus" NOT NULL DEFAULT 'DRAFT',
  notes TEXT,
  total_variance_value DECIMAL(14, 2) NOT NULL DEFAULT 0,
  total_deduction DECIMAL(14, 2) NOT NULL DEFAULT 0,
  submitted_at TIMESTAMPTZ,
  approved_at TIMESTAMPTZ,
  approved_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID
);

CREATE INDEX IF NOT EXISTS retail_branch_stock_audits_branch_idx
  ON manufacture.retail_branch_stock_audits (tenant_id, retail_branch_id, audit_date DESC);

CREATE TABLE IF NOT EXISTS manufacture.retail_branch_stock_audit_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  audit_id UUID NOT NULL REFERENCES manufacture.retail_branch_stock_audits(id) ON DELETE CASCADE,
  tenant_product_variant_id UUID NOT NULL,
  product_name VARCHAR(255) NOT NULL,
  system_qty DECIMAL(14, 4) NOT NULL DEFAULT 0,
  physical_qty DECIMAL(14, 4) NOT NULL DEFAULT 0,
  variance_qty DECIMAL(14, 4) NOT NULL DEFAULT 0,
  variance_type manufacture."ManufactureRetailAuditVarianceType",
  unit_cost DECIMAL(14, 4),
  variance_value DECIMAL(14, 2) NOT NULL DEFAULT 0,
  photo_url VARCHAR(500),
  notes TEXT,
  deduction_target manufacture."ManufactureRetailDamageDeductionTarget",
  deduction_employee_id UUID REFERENCES manufacture.employees(id),
  deduction_amount DECIMAL(14, 2) NOT NULL DEFAULT 0,
  stock_adjusted BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS retail_branch_stock_audit_lines_audit_idx
  ON manufacture.retail_branch_stock_audit_lines (tenant_id, audit_id);

CREATE TABLE IF NOT EXISTS manufacture.retail_branch_commission_statements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  retail_branch_id UUID NOT NULL REFERENCES manufacture.retail_branches(id) ON DELETE CASCADE,
  period_month DATE NOT NULL,
  gross_sales DECIMAL(14, 2) NOT NULL DEFAULT 0,
  cogs DECIMAL(14, 2) NOT NULL DEFAULT 0,
  expenses DECIMAL(14, 2) NOT NULL DEFAULT 0,
  net_profit DECIMAL(14, 2) NOT NULL DEFAULT 0,
  commission_pct DECIMAL(5, 2) NOT NULL DEFAULT 0,
  commission_amount DECIMAL(14, 2) NOT NULL DEFAULT 0,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID
);

CREATE UNIQUE INDEX IF NOT EXISTS retail_branch_commission_statements_month_uidx
  ON manufacture.retail_branch_commission_statements (tenant_id, retail_branch_id, period_month);
