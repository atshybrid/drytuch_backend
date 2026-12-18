-- Advanced HRM: leave, advances, fines, exit clearance, attendance photos, payroll line breakdown

DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureLeaveRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureAdvanceStatus" AS ENUM ('OPEN', 'PARTIALLY_RECOVERED', 'CLOSED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureDeductionType" AS ENUM ('FINE', 'ADVANCE_RECOVERY', 'OTHER');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureExitClearanceStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'CLEARED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS manufacture.leave_types (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  code VARCHAR(20) NOT NULL,
  name VARCHAR(80) NOT NULL,
  annual_days DECIMAL(5,1) NOT NULL DEFAULT 0,
  is_paid BOOLEAN NOT NULL DEFAULT true,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

CREATE TABLE IF NOT EXISTS manufacture.leave_balances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  employee_id UUID NOT NULL REFERENCES manufacture.employees(id) ON DELETE CASCADE,
  leave_type_id UUID NOT NULL REFERENCES manufacture.leave_types(id),
  year INT NOT NULL,
  allotted DECIMAL(5,1) NOT NULL DEFAULT 0,
  used DECIMAL(5,1) NOT NULL DEFAULT 0,
  remaining DECIMAL(5,1) NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (employee_id, leave_type_id, year)
);
CREATE INDEX IF NOT EXISTS leave_balances_tenant_year_idx ON manufacture.leave_balances (tenant_id, year);

CREATE TABLE IF NOT EXISTS manufacture.leave_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  employee_id UUID NOT NULL REFERENCES manufacture.employees(id) ON DELETE CASCADE,
  leave_type_id UUID NOT NULL REFERENCES manufacture.leave_types(id),
  from_date DATE NOT NULL,
  to_date DATE NOT NULL,
  days DECIMAL(5,1) NOT NULL,
  reason TEXT,
  status manufacture."ManufactureLeaveRequestStatus" NOT NULL DEFAULT 'PENDING',
  rejection_reason VARCHAR(300),
  approved_by UUID,
  approved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID
);
CREATE INDEX IF NOT EXISTS leave_requests_tenant_status_idx ON manufacture.leave_requests (tenant_id, status);

CREATE TABLE IF NOT EXISTS manufacture.employee_advances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  employee_id UUID NOT NULL REFERENCES manufacture.employees(id) ON DELETE CASCADE,
  amount DECIMAL(12,2) NOT NULL,
  recovered_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  reason VARCHAR(300),
  advance_date DATE NOT NULL,
  status manufacture."ManufactureAdvanceStatus" NOT NULL DEFAULT 'OPEN',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID
);
CREATE INDEX IF NOT EXISTS employee_advances_tenant_emp_idx ON manufacture.employee_advances (tenant_id, employee_id, status);

CREATE TABLE IF NOT EXISTS manufacture.employee_deductions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  employee_id UUID NOT NULL REFERENCES manufacture.employees(id) ON DELETE CASCADE,
  deduction_type manufacture."ManufactureDeductionType" NOT NULL,
  amount DECIMAL(12,2) NOT NULL,
  reason VARCHAR(300),
  deduction_date DATE NOT NULL,
  is_recovered BOOLEAN NOT NULL DEFAULT false,
  payroll_line_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID
);
CREATE INDEX IF NOT EXISTS employee_deductions_tenant_emp_idx ON manufacture.employee_deductions (tenant_id, employee_id, is_recovered);

CREATE TABLE IF NOT EXISTS manufacture.exit_clearances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  employee_id UUID NOT NULL REFERENCES manufacture.employees(id) ON DELETE CASCADE,
  resigned_at DATE NOT NULL,
  last_working_date DATE NOT NULL,
  notice_served_days INT,
  status manufacture."ManufactureExitClearanceStatus" NOT NULL DEFAULT 'PENDING',
  checklist JSONB NOT NULL DEFAULT '[]',
  final_settlement DECIMAL(12,2),
  notes TEXT,
  cleared_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID
);
CREATE INDEX IF NOT EXISTS exit_clearances_tenant_status_idx ON manufacture.exit_clearances (tenant_id, status);

ALTER TABLE manufacture.employee_attendance ADD COLUMN IF NOT EXISTS check_in_photo_url VARCHAR(500);
ALTER TABLE manufacture.employee_attendance ADD COLUMN IF NOT EXISTS check_out_photo_url VARCHAR(500);

ALTER TABLE manufacture.payroll_lines ADD COLUMN IF NOT EXISTS fine_deduction DECIMAL(12,2) NOT NULL DEFAULT 0;
ALTER TABLE manufacture.payroll_lines ADD COLUMN IF NOT EXISTS advance_recovery DECIMAL(12,2) NOT NULL DEFAULT 0;
ALTER TABLE manufacture.payroll_lines ADD COLUMN IF NOT EXISTS incentive_notes VARCHAR(300);
ALTER TABLE manufacture.payroll_lines ADD COLUMN IF NOT EXISTS line_notes VARCHAR(300);
