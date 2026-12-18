-- E-way bill number on supply bills (sales dispatch)
ALTER TABLE manufacture.supply_bills
  ADD COLUMN IF NOT EXISTS eway_bill_no VARCHAR(30);

CREATE INDEX IF NOT EXISTS supply_bills_eway_idx
  ON manufacture.supply_bills (tenant_id, eway_bill_no)
  WHERE eway_bill_no IS NOT NULL;
