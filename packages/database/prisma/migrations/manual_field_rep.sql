-- Field rep: fleet assignment, supply bill site link, cash handover, payment owner step
-- Run: psql "$DATABASE_URL" -f packages/database/prisma/migrations/manual_field_rep.sql

ALTER TYPE manufacture."ManufacturePaymentApprovalStatus" ADD VALUE IF NOT EXISTS 'PENDING_OWNER';

ALTER TABLE manufacture.supply_bills
  ADD COLUMN IF NOT EXISTS work_site_id UUID REFERENCES manufacture.work_sites(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS field_employee_id UUID REFERENCES manufacture.employees(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS supply_bills_tenant_work_site ON manufacture.supply_bills (tenant_id, work_site_id);

ALTER TABLE manufacture.supply_bill_payments
  ADD COLUMN IF NOT EXISTS owner_approved_by UUID,
  ADD COLUMN IF NOT EXISTS owner_approved_at TIMESTAMPTZ;

CREATE TYPE manufacture."ManufactureFieldCashHandoverStatus" AS ENUM (
  'SUBMITTED',
  'ACCOUNTANT_APPROVED',
  'OWNER_APPROVED',
  'REJECTED'
);

CREATE TABLE IF NOT EXISTS manufacture.field_cash_handovers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  employee_id UUID NOT NULL REFERENCES manufacture.employees(id) ON DELETE CASCADE,
  legal_entity_id UUID,
  business_date DATE NOT NULL,
  amount_inr DECIMAL(14, 2) NOT NULL,
  notes TEXT,
  status manufacture."ManufactureFieldCashHandoverStatus" NOT NULL DEFAULT 'SUBMITTED',
  submitted_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  accountant_approved_by UUID,
  accountant_approved_at TIMESTAMPTZ,
  owner_approved_by UUID,
  owner_approved_at TIMESTAMPTZ,
  rejected_by UUID,
  rejected_at TIMESTAMPTZ,
  rejection_reason TEXT,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS field_cash_handovers_tenant_status ON manufacture.field_cash_handovers (tenant_id, status);
CREATE INDEX IF NOT EXISTS field_cash_handovers_tenant_employee_date ON manufacture.field_cash_handovers (tenant_id, employee_id, business_date);

CREATE TABLE IF NOT EXISTS manufacture.fleet_vehicle_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  vehicle_id UUID NOT NULL REFERENCES manufacture.fleet_vehicles(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES manufacture.employees(id) ON DELETE CASCADE,
  is_primary BOOLEAN NOT NULL DEFAULT true,
  active_from DATE NOT NULL DEFAULT CURRENT_DATE,
  active_to DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID,
  UNIQUE (tenant_id, employee_id, vehicle_id)
);

CREATE INDEX IF NOT EXISTS fleet_vehicle_assignments_employee ON manufacture.fleet_vehicle_assignments (tenant_id, employee_id);

INSERT INTO identity.permissions (id, code, name, module, created_at, updated_at)
SELECT gen_random_uuid(), v.code, v.name, 'manufacture', NOW(), NOW()
FROM (VALUES
  ('manufacture.field.desk', 'Field rep mobile desk'),
  ('manufacture.field.cash.handover', 'Submit field cash handover'),
  ('manufacture.field.cash.approve', 'Approve field cash (accounts)'),
  ('manufacture.field.cash.owner', 'Owner approve field cash'),
  ('manufacture.fleet.log', 'Fleet odometer logs (field)')
) AS v(code, name)
WHERE NOT EXISTS (SELECT 1 FROM identity.permissions p WHERE p.code = v.code);
