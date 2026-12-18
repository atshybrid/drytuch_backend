-- Split tender + employee discount coupons (run on manufacture schema DB)
ALTER TYPE manufacture."ManufactureSalePaymentMode" ADD VALUE IF NOT EXISTS 'SPLIT';

ALTER TABLE manufacture.retail_discount_codes
  ADD COLUMN IF NOT EXISTS employee_id UUID,
  ADD COLUMN IF NOT EXISTS max_uses INT NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS use_count INT NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS retail_discount_codes_tenant_employee_idx
  ON manufacture.retail_discount_codes (tenant_id, employee_id);
