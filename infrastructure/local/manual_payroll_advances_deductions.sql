-- Payroll: advance recovery modes, interest, scheduled deductions, manual line adjust
-- Safe to run on existing manufacture schema (additive columns + enums).

DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureAdvanceRecoveryMode" AS ENUM ('AUTO_CAP', 'FIXED_MONTHLY', 'ONE_TIME');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureDeductionSchedule" AS ENUM ('ONE_TIME', 'MONTHLY');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE manufacture.employee_advances
  ADD COLUMN IF NOT EXISTS recovery_mode manufacture."ManufactureAdvanceRecoveryMode" NOT NULL DEFAULT 'AUTO_CAP',
  ADD COLUMN IF NOT EXISTS monthly_recovery_amount NUMERIC(12, 2),
  ADD COLUMN IF NOT EXISTS interest_rate_pct_monthly NUMERIC(5, 2) NOT NULL DEFAULT 0;

ALTER TABLE manufacture.employee_deductions
  ADD COLUMN IF NOT EXISTS recovered_amount NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS schedule manufacture."ManufactureDeductionSchedule" NOT NULL DEFAULT 'ONE_TIME',
  ADD COLUMN IF NOT EXISTS monthly_amount NUMERIC(12, 2);

ALTER TABLE manufacture.payroll_lines
  ADD COLUMN IF NOT EXISTS advance_interest NUMERIC(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS manual_adjustment NUMERIC(12, 2) NOT NULL DEFAULT 0;
