-- Phase 5: Retail branches — profile (invoice/GST/logo), staff approval, stock requests

ALTER TABLE manufacture.retail_branches
  ADD COLUMN IF NOT EXISTS branch_profile JSONB NOT NULL DEFAULT '{}';

DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureRetailBranchStaffApprovalStatus" AS ENUM (
    'PENDING_APPROVAL',
    'ACTIVE',
    'REJECTED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE manufacture.retail_branch_staff
  ADD COLUMN IF NOT EXISTS approval_status manufacture."ManufactureRetailBranchStaffApprovalStatus"
    NOT NULL DEFAULT 'ACTIVE';

ALTER TABLE manufacture.retail_branch_staff
  ADD COLUMN IF NOT EXISTS approved_by UUID;

ALTER TABLE manufacture.retail_branch_staff
  ADD COLUMN IF NOT EXISTS approved_at TIMESTAMPTZ;

ALTER TABLE manufacture.retail_branch_staff
  ADD COLUMN IF NOT EXISTS rejection_reason TEXT;

DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureRetailStockRequestStatus" AS ENUM (
    'PENDING',
    'APPROVED',
    'REJECTED',
    'DISPATCHED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS manufacture.retail_branch_stock_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  retail_branch_id UUID NOT NULL REFERENCES manufacture.retail_branches(id) ON DELETE CASCADE,
  request_no VARCHAR(30) NOT NULL,
  status manufacture."ManufactureRetailStockRequestStatus" NOT NULL DEFAULT 'PENDING',
  lines JSONB NOT NULL DEFAULT '[]',
  notes TEXT,
  stock_transfer_id UUID,
  requested_by UUID,
  approved_by UUID,
  approved_at TIMESTAMPTZ,
  rejected_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS retail_branch_stock_requests_no_uidx
  ON manufacture.retail_branch_stock_requests (tenant_id, request_no);

CREATE INDEX IF NOT EXISTS retail_branch_stock_requests_branch_idx
  ON manufacture.retail_branch_stock_requests (tenant_id, retail_branch_id, created_at DESC);

-- Branch operating permissions
INSERT INTO identity.permissions (id, code, name, module, created_at, updated_at)
SELECT gen_random_uuid(), 'manufacture.branch.sales', 'Retail branch counter sales', 'manufacture', now(), now()
WHERE NOT EXISTS (SELECT 1 FROM identity.permissions WHERE code = 'manufacture.branch.sales');

INSERT INTO identity.permissions (id, code, name, module, created_at, updated_at)
SELECT gen_random_uuid(), 'manufacture.branch.manage', 'Retail branch team & settings', 'manufacture', now(), now()
WHERE NOT EXISTS (SELECT 1 FROM identity.permissions WHERE code = 'manufacture.branch.manage');

INSERT INTO identity.permissions (id, code, name, module, created_at, updated_at)
SELECT gen_random_uuid(), 'manufacture.branch.stock_request', 'Request stock from HQ', 'manufacture', now(), now()
WHERE NOT EXISTS (SELECT 1 FROM identity.permissions WHERE code = 'manufacture.branch.stock_request');
