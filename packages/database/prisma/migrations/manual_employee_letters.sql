-- Offer / appointment letter studio (Prisma enum names — must match schema.prisma).
-- Replaces early local script that used hrm_letter_type / hrm_letter_status.

DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureHrmLetterType" AS ENUM ('OFFER', 'APPOINTMENT');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureHrmLetterStatus" AS ENUM ('DRAFT', 'ISSUED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- Wrong enum names from infrastructure/local/manual_employee_letters.sql (pre-Prisma fix).
DROP TABLE IF EXISTS manufacture.employee_letters;
DROP TYPE IF EXISTS manufacture.hrm_letter_type CASCADE;
DROP TYPE IF EXISTS manufacture.hrm_letter_status CASCADE;

CREATE TABLE IF NOT EXISTS manufacture.employee_letters (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  employee_id uuid NOT NULL REFERENCES manufacture.employees(id) ON DELETE CASCADE,
  letter_type manufacture."ManufactureHrmLetterType" NOT NULL,
  status manufacture."ManufactureHrmLetterStatus" NOT NULL DEFAULT 'DRAFT',
  ref_no varchar(40),
  overrides jsonb NOT NULL DEFAULT '{}'::jsonb,
  issued_at timestamp(3),
  issued_by uuid,
  created_at timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at timestamp(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (tenant_id, employee_id, letter_type)
);

CREATE TABLE IF NOT EXISTS manufacture.hrm_letter_ref_sequences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  year int NOT NULL,
  last_seq int NOT NULL DEFAULT 0,
  UNIQUE (tenant_id, year)
);

CREATE INDEX IF NOT EXISTS employee_letters_tenant_status_idx
  ON manufacture.employee_letters (tenant_id, status);
CREATE INDEX IF NOT EXISTS employee_letters_tenant_employee_idx
  ON manufacture.employee_letters (tenant_id, employee_id);
