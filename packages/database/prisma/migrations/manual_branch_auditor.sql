-- Branch stock auditor role, two-step audit approval, travel (TA/DA) claims
-- Run: psql "$DATABASE_URL" -f packages/database/prisma/migrations/manual_branch_auditor.sql

ALTER TYPE manufacture."ManufactureRetailAuditStatus" ADD VALUE IF NOT EXISTS 'ACCOUNTANT_APPROVED';

ALTER TABLE manufacture.retail_branch_stock_audits
  ADD COLUMN IF NOT EXISTS accountant_approved_by UUID,
  ADD COLUMN IF NOT EXISTS accountant_approved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS owner_approved_by UUID,
  ADD COLUMN IF NOT EXISTS owner_approved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS waive_deduction BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS manufacture.branch_auditor_visits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  retail_branch_id UUID NOT NULL REFERENCES manufacture.retail_branches(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES manufacture.employees(id) ON DELETE CASCADE,
  visited_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  latitude NUMERIC(10, 7),
  longitude NUMERIC(10, 7),
  notes VARCHAR(300),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS branch_auditor_visits_employee ON manufacture.branch_auditor_visits (tenant_id, employee_id, visited_at DESC);
CREATE INDEX IF NOT EXISTS branch_auditor_visits_branch ON manufacture.branch_auditor_visits (tenant_id, retail_branch_id, visited_at DESC);

CREATE TYPE manufacture."ManufactureBranchAuditorTravelStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED');

CREATE TABLE IF NOT EXISTS manufacture.branch_auditor_travel_claims (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  employee_id UUID NOT NULL REFERENCES manufacture.employees(id) ON DELETE CASCADE,
  retail_branch_id UUID REFERENCES manufacture.retail_branches(id) ON DELETE SET NULL,
  claim_date DATE NOT NULL DEFAULT CURRENT_DATE,
  ta_amount DECIMAL(14, 2) NOT NULL DEFAULT 0,
  da_amount DECIMAL(14, 2) NOT NULL DEFAULT 0,
  distance_km DECIMAL(10, 2),
  notes TEXT,
  proof_url VARCHAR(500),
  status manufacture."ManufactureBranchAuditorTravelStatus" NOT NULL DEFAULT 'DRAFT',
  submitted_at TIMESTAMPTZ,
  approved_by UUID,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID
);

CREATE INDEX IF NOT EXISTS branch_auditor_travel_claims_employee ON manufacture.branch_auditor_travel_claims (tenant_id, employee_id, claim_date DESC);

INSERT INTO identity.permissions (id, code, name, module, created_at, updated_at)
VALUES
  (gen_random_uuid(), 'manufacture.branch.audit', 'Branch stock audit (physical count)', 'manufacture', now(), now()),
  (gen_random_uuid(), 'manufacture.branch.audit.approve.accounts', 'Approve branch audits (accounts)', 'manufacture', now(), now()),
  (gen_random_uuid(), 'manufacture.branch.audit.approve.owner', 'Approve branch audit deductions (owner)', 'manufacture', now(), now()),
  (gen_random_uuid(), 'manufacture.branch.audit.travel', 'Branch auditor TA/DA claims', 'manufacture', now(), now())
ON CONFLICT (code) DO NOTHING;

INSERT INTO identity.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM identity.roles r
CROSS JOIN identity.permissions p
WHERE r.tenant_id = r.tenant_id
  AND r.code IN ('MFG_OWNER', 'TENANT_ADMIN', 'MFG_ACCOUNTANT')
  AND p.code IN (
    'manufacture.branch.audit',
    'manufacture.branch.audit.approve.accounts',
    'manufacture.branch.audit.approve.owner',
    'manufacture.branch.audit.travel'
  )
ON CONFLICT DO NOTHING;
