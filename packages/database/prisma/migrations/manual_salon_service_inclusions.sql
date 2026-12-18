ALTER TABLE salon.salon_services
  ADD COLUMN IF NOT EXISTS inclusions TEXT[] NOT NULL DEFAULT '{}';

ALTER TABLE salon.salon_payroll_lines
  ADD COLUMN IF NOT EXISTS paid_at TIMESTAMPTZ;
