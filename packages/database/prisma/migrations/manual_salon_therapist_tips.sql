-- Tips, commission, staff salary for therapist payroll
ALTER TABLE salon.salon_staff
  ADD COLUMN IF NOT EXISTS base_salary DECIMAL(12,2);

ALTER TABLE salon.salon_invoices
  ADD COLUMN IF NOT EXISTS tip_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS staff_tips JSONB;

ALTER TABLE salon.salon_invoice_lines
  ADD COLUMN IF NOT EXISTS commission_pct DECIMAL(5,2),
  ADD COLUMN IF NOT EXISTS commission_amount DECIMAL(12,2) NOT NULL DEFAULT 0;
