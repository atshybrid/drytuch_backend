-- Stock transfer transit hub: track in-transit stock in a dedicated warehouse ledger

ALTER TABLE manufacture.stock_transfers
  ADD COLUMN IF NOT EXISTS transit_warehouse_id UUID;

CREATE INDEX IF NOT EXISTS stock_transfers_transit_wh_idx
  ON manufacture.stock_transfers (tenant_id, transit_warehouse_id);
