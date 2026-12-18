-- Phase 1: Retail branches (honey sub-industry) — enable flag, profiles, staff, branch sales link

ALTER TABLE manufacture.settings
  ADD COLUMN IF NOT EXISTS branch_config JSONB NOT NULL DEFAULT '{"enabled":false,"subIndustry":"honey"}';

DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureRetailBranchType" AS ENUM ('DIRECT', 'CHANNEL_PARTNER', 'MOVING');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureRetailBranchStaffRole" AS ENUM ('MANAGER', 'SALES', 'ASSISTANT');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS manufacture.retail_branches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  branch_id UUID NOT NULL,
  warehouse_id UUID NOT NULL,
  code VARCHAR(50) NOT NULL,
  name VARCHAR(255) NOT NULL,
  branch_type manufacture."ManufactureRetailBranchType" NOT NULL DEFAULT 'DIRECT',
  status VARCHAR(20) NOT NULL DEFAULT 'ACTIVE',
  contact_phone VARCHAR(20),
  address TEXT,
  city VARCHAR(100),
  state VARCHAR(100),
  partner_name VARCHAR(255),
  investment_amount DECIMAL(14, 2),
  agreement_doc_url VARCHAR(500),
  event_start_date DATE,
  event_end_date DATE,
  location_note VARCHAR(500),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID
);

CREATE UNIQUE INDEX IF NOT EXISTS retail_branches_tenant_code_uidx
  ON manufacture.retail_branches (tenant_id, code);

CREATE UNIQUE INDEX IF NOT EXISTS retail_branches_warehouse_uidx
  ON manufacture.retail_branches (tenant_id, warehouse_id);

CREATE INDEX IF NOT EXISTS retail_branches_tenant_status_idx
  ON manufacture.retail_branches (tenant_id, status);

CREATE TABLE IF NOT EXISTS manufacture.retail_branch_staff (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  retail_branch_id UUID NOT NULL REFERENCES manufacture.retail_branches(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES manufacture.employees(id) ON DELETE CASCADE,
  staff_role manufacture."ManufactureRetailBranchStaffRole" NOT NULL,
  is_primary BOOLEAN NOT NULL DEFAULT false,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID
);

CREATE UNIQUE INDEX IF NOT EXISTS retail_branch_staff_unique
  ON manufacture.retail_branch_staff (tenant_id, retail_branch_id, employee_id);

CREATE INDEX IF NOT EXISTS retail_branch_staff_branch_idx
  ON manufacture.retail_branch_staff (tenant_id, retail_branch_id);

ALTER TABLE manufacture.supply_bills
  ADD COLUMN IF NOT EXISTS retail_branch_id UUID REFERENCES manufacture.retail_branches(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS warehouse_id UUID;

CREATE INDEX IF NOT EXISTS supply_bills_retail_branch_idx
  ON manufacture.supply_bills (tenant_id, retail_branch_id, bill_date);
