-- Stock transfer line lot / expiry traceability (finished goods)
ALTER TABLE manufacture.stock_transfer_lines
  ADD COLUMN IF NOT EXISTS lot_no VARCHAR(50),
  ADD COLUMN IF NOT EXISTS expiry_date DATE,
  ADD COLUMN IF NOT EXISTS production_batch_id UUID;

CREATE INDEX IF NOT EXISTS idx_stock_transfer_lines_batch
  ON manufacture.stock_transfer_lines (tenant_id, production_batch_id)
  WHERE production_batch_id IS NOT NULL;
