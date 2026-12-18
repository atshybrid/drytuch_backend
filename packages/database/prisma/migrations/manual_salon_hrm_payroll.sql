-- Salon HRM: payroll runs, attendance
CREATE TYPE salon."SalonPayrollStatus" AS ENUM ('DRAFT', 'APPROVED', 'PAID');
CREATE TYPE salon."SalonAttendanceStatus" AS ENUM ('PRESENT', 'ABSENT', 'HALF_DAY', 'LEAVE');

CREATE TABLE IF NOT EXISTS salon.salon_payroll_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  period_from DATE NOT NULL,
  period_to DATE NOT NULL,
  status salon."SalonPayrollStatus" NOT NULL DEFAULT 'DRAFT',
  total_net DECIMAL(12,2) NOT NULL DEFAULT 0,
  notes TEXT,
  approved_at TIMESTAMPTZ,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS salon_payroll_runs_tenant_idx ON salon.salon_payroll_runs (tenant_id, period_from);

CREATE TABLE IF NOT EXISTS salon.salon_payroll_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payroll_run_id UUID NOT NULL REFERENCES salon.salon_payroll_runs(id) ON DELETE CASCADE,
  staff_id UUID NOT NULL REFERENCES salon.salon_staff(id),
  services_count INT NOT NULL DEFAULT 0,
  revenue DECIMAL(12,2) NOT NULL DEFAULT 0,
  commission DECIMAL(12,2) NOT NULL DEFAULT 0,
  tips DECIMAL(12,2) NOT NULL DEFAULT 0,
  base_salary DECIMAL(12,2) NOT NULL DEFAULT 0,
  deductions DECIMAL(12,2) NOT NULL DEFAULT 0,
  net_pay DECIMAL(12,2) NOT NULL DEFAULT 0,
  days_present INT NOT NULL DEFAULT 0,
  UNIQUE (payroll_run_id, staff_id)
);

CREATE TABLE IF NOT EXISTS salon.salon_staff_attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  staff_id UUID NOT NULL REFERENCES salon.salon_staff(id),
  date DATE NOT NULL,
  status salon."SalonAttendanceStatus" NOT NULL DEFAULT 'PRESENT',
  check_in TIMESTAMPTZ,
  check_out TIMESTAMPTZ,
  notes VARCHAR(255),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, staff_id, date)
);
CREATE INDEX IF NOT EXISTS salon_attendance_tenant_date_idx ON salon.salon_staff_attendance (tenant_id, date);
