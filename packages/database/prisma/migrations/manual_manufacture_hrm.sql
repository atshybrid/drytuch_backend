-- Manufacturing HRM: departments, designations, shifts, employee extensions, attendance, payroll

DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureEmployeeType" AS ENUM (
    'PERMANENT', 'CONTRACT', 'DAILY_WAGE', 'INTERN', 'FIELD_SALES', 'OUTSOURCED'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureWageType" AS ENUM ('MONTHLY', 'DAILY', 'HOURLY');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureAttendanceStatus" AS ENUM (
    'PRESENT', 'ABSENT', 'HALF_DAY', 'LEAVE', 'HOLIDAY', 'ON_DUTY'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE manufacture."ManufacturePayrollStatus" AS ENUM ('DRAFT', 'APPROVED', 'PAID');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureEmployeeDocType" AS ENUM (
    'AADHAAR', 'PAN', 'PHOTO', 'OFFER_LETTER', 'AGREEMENT', 'EXPERIENCE_CERTIFICATE', 'OTHER'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS manufacture.departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  code VARCHAR(30) NOT NULL,
  name VARCHAR(100) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

CREATE TABLE IF NOT EXISTS manufacture.designations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  department_id UUID REFERENCES manufacture.departments(id),
  code VARCHAR(30) NOT NULL,
  name VARCHAR(100) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INT NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

CREATE TABLE IF NOT EXISTS manufacture.shifts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  code VARCHAR(20) NOT NULL,
  name VARCHAR(80) NOT NULL,
  start_time VARCHAR(8) NOT NULL,
  end_time VARCHAR(8) NOT NULL,
  grace_minutes INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

ALTER TABLE manufacture.employees ADD COLUMN IF NOT EXISTS email VARCHAR(150);
ALTER TABLE manufacture.employees ADD COLUMN IF NOT EXISTS department_id UUID REFERENCES manufacture.departments(id);
ALTER TABLE manufacture.employees ADD COLUMN IF NOT EXISTS designation_id UUID REFERENCES manufacture.designations(id);
ALTER TABLE manufacture.employees ADD COLUMN IF NOT EXISTS shift_id UUID REFERENCES manufacture.shifts(id);
ALTER TABLE manufacture.employees ADD COLUMN IF NOT EXISTS user_id UUID;
ALTER TABLE manufacture.employees ADD COLUMN IF NOT EXISTS employee_type manufacture."ManufactureEmployeeType" NOT NULL DEFAULT 'PERMANENT';
ALTER TABLE manufacture.employees ADD COLUMN IF NOT EXISTS wage_type manufacture."ManufactureWageType" NOT NULL DEFAULT 'MONTHLY';
ALTER TABLE manufacture.employees ADD COLUMN IF NOT EXISTS monthly_salary DECIMAL(12,2);
ALTER TABLE manufacture.employees ADD COLUMN IF NOT EXISTS is_field_staff BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE manufacture.employees ADD COLUMN IF NOT EXISTS work_location VARCHAR(150);
ALTER TABLE manufacture.employees ADD COLUMN IF NOT EXISTS territory VARCHAR(100);
ALTER TABLE manufacture.employees ADD COLUMN IF NOT EXISTS address TEXT;
ALTER TABLE manufacture.employees ADD COLUMN IF NOT EXISTS date_of_birth DATE;
ALTER TABLE manufacture.employees ADD COLUMN IF NOT EXISTS pan_no VARCHAR(15);
ALTER TABLE manufacture.employees ADD COLUMN IF NOT EXISTS aadhaar_no VARCHAR(20);
ALTER TABLE manufacture.employees ADD COLUMN IF NOT EXISTS bank_name VARCHAR(100);
ALTER TABLE manufacture.employees ADD COLUMN IF NOT EXISTS bank_account_no VARCHAR(30);
ALTER TABLE manufacture.employees ADD COLUMN IF NOT EXISTS bank_ifsc VARCHAR(15);
ALTER TABLE manufacture.employees ADD COLUMN IF NOT EXISTS notice_period_days INT;
ALTER TABLE manufacture.employees ADD COLUMN IF NOT EXISTS probation_end_date DATE;
ALTER TABLE manufacture.employees ADD COLUMN IF NOT EXISTS agreement_start_date DATE;
ALTER TABLE manufacture.employees ADD COLUMN IF NOT EXISTS agreement_end_date DATE;
ALTER TABLE manufacture.employees ADD COLUMN IF NOT EXISTS pf_enabled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE manufacture.employees ADD COLUMN IF NOT EXISTS esi_enabled BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE manufacture.employees ADD COLUMN IF NOT EXISTS emergency_contact VARCHAR(100);
ALTER TABLE manufacture.employees ADD COLUMN IF NOT EXISTS emergency_mobile VARCHAR(15);
ALTER TABLE manufacture.employees ADD COLUMN IF NOT EXISTS resigned_at DATE;
ALTER TABLE manufacture.employees ADD COLUMN IF NOT EXISTS last_working_date DATE;
ALTER TABLE manufacture.employees ADD COLUMN IF NOT EXISTS created_by UUID;

CREATE INDEX IF NOT EXISTS employees_tenant_dept_idx ON manufacture.employees (tenant_id, department_id);
CREATE INDEX IF NOT EXISTS employees_tenant_type_idx ON manufacture.employees (tenant_id, employee_type);

CREATE TABLE IF NOT EXISTS manufacture.employee_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  employee_id UUID NOT NULL REFERENCES manufacture.employees(id) ON DELETE CASCADE,
  doc_type manufacture."ManufactureEmployeeDocType" NOT NULL,
  title VARCHAR(150) NOT NULL,
  file_url VARCHAR(500) NOT NULL,
  file_name VARCHAR(200),
  expires_at DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID
);
CREATE INDEX IF NOT EXISTS employee_documents_tenant_emp_idx ON manufacture.employee_documents (tenant_id, employee_id);

CREATE TABLE IF NOT EXISTS manufacture.employee_experiences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  employee_id UUID NOT NULL REFERENCES manufacture.employees(id) ON DELETE CASCADE,
  company_name VARCHAR(150) NOT NULL,
  role_title VARCHAR(100) NOT NULL,
  from_date DATE,
  to_date DATE,
  description TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS employee_experiences_tenant_emp_idx ON manufacture.employee_experiences (tenant_id, employee_id);

CREATE TABLE IF NOT EXISTS manufacture.employee_attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  employee_id UUID NOT NULL REFERENCES manufacture.employees(id) ON DELETE CASCADE,
  shift_id UUID REFERENCES manufacture.shifts(id),
  work_date DATE NOT NULL,
  status manufacture."ManufactureAttendanceStatus" NOT NULL DEFAULT 'PRESENT',
  check_in TIMESTAMPTZ,
  check_out TIMESTAMPTZ,
  hours_worked DECIMAL(5,2),
  latitude DECIMAL(10,7),
  longitude DECIMAL(10,7),
  location_note VARCHAR(200),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID,
  UNIQUE (employee_id, work_date)
);
CREATE INDEX IF NOT EXISTS employee_attendance_tenant_date_idx ON manufacture.employee_attendance (tenant_id, work_date);

CREATE TABLE IF NOT EXISTS manufacture.payroll_runs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  period_from DATE NOT NULL,
  period_to DATE NOT NULL,
  status manufacture."ManufacturePayrollStatus" NOT NULL DEFAULT 'DRAFT',
  total_gross DECIMAL(14,2) NOT NULL DEFAULT 0,
  total_deductions DECIMAL(14,2) NOT NULL DEFAULT 0,
  total_net DECIMAL(14,2) NOT NULL DEFAULT 0,
  notes TEXT,
  approved_at TIMESTAMPTZ,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID
);
CREATE INDEX IF NOT EXISTS payroll_runs_tenant_period_idx ON manufacture.payroll_runs (tenant_id, period_from);

CREATE TABLE IF NOT EXISTS manufacture.payroll_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payroll_run_id UUID NOT NULL REFERENCES manufacture.payroll_runs(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES manufacture.employees(id),
  wage_type manufacture."ManufactureWageType" NOT NULL,
  days_present DECIMAL(5,2) NOT NULL DEFAULT 0,
  base_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  incentives DECIMAL(12,2) NOT NULL DEFAULT 0,
  deductions DECIMAL(12,2) NOT NULL DEFAULT 0,
  pf_deduction DECIMAL(12,2) NOT NULL DEFAULT 0,
  esi_deduction DECIMAL(12,2) NOT NULL DEFAULT 0,
  other_deduction DECIMAL(12,2) NOT NULL DEFAULT 0,
  net_pay DECIMAL(12,2) NOT NULL DEFAULT 0,
  UNIQUE (payroll_run_id, employee_id)
);
