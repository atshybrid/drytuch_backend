-- Cafe staff payroll columns (wage_type, base_salary, daily_wage)
-- Run: psql "$DATABASE_URL" -f packages/database/prisma/migrations/manual_cafe_staff_wage.sql

DO $$ BEGIN
  CREATE TYPE cafe."CafeWageType" AS ENUM ('MONTHLY', 'DAILY');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE cafe.cafe_staff
  ADD COLUMN IF NOT EXISTS wage_type cafe."CafeWageType" NOT NULL DEFAULT 'MONTHLY',
  ADD COLUMN IF NOT EXISTS base_salary NUMERIC(12, 2),
  ADD COLUMN IF NOT EXISTS daily_wage NUMERIC(12, 2);

ALTER TABLE cafe.cafe_payroll_lines
  ADD COLUMN IF NOT EXISTS wage_type cafe."CafeWageType";

UPDATE cafe.cafe_payroll_lines SET wage_type = 'MONTHLY' WHERE wage_type IS NULL;

ALTER TABLE cafe.cafe_payroll_lines
  ALTER COLUMN wage_type SET NOT NULL;
