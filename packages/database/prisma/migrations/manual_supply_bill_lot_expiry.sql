-- Lot / expiry on supply bill lines (FIFO production batch traceability)

ALTER TABLE manufacture.supply_bill_lines
  ADD COLUMN IF NOT EXISTS lot_no VARCHAR(50),
  ADD COLUMN IF NOT EXISTS expiry_date DATE,
  ADD COLUMN IF NOT EXISTS production_batch_id UUID;

CREATE INDEX IF NOT EXISTS supply_bill_lines_lot_idx
  ON manufacture.supply_bill_lines (supply_bill_id, lot_no);
