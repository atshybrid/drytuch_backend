-- Stock transfer: gate pass link, driver info, live transport location pings

ALTER TABLE manufacture.gate_passes
  ADD COLUMN IF NOT EXISTS stock_transfer_id UUID REFERENCES manufacture.stock_transfers(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS gate_passes_stock_transfer_id_uidx
  ON manufacture.gate_passes (stock_transfer_id)
  WHERE stock_transfer_id IS NOT NULL;

ALTER TABLE manufacture.stock_transfers
  ADD COLUMN IF NOT EXISTS driver_name VARCHAR(120),
  ADD COLUMN IF NOT EXISTS driver_mobile VARCHAR(15),
  ADD COLUMN IF NOT EXISTS driver_track_token VARCHAR(80),
  ADD COLUMN IF NOT EXISTS last_lat DECIMAL(10,7),
  ADD COLUMN IF NOT EXISTS last_lng DECIMAL(10,7),
  ADD COLUMN IF NOT EXISTS last_location_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS stock_transfers_driver_track_token_uidx
  ON manufacture.stock_transfers (driver_track_token)
  WHERE driver_track_token IS NOT NULL;

CREATE TABLE IF NOT EXISTS manufacture.stock_transfer_location_pings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  transfer_id UUID NOT NULL REFERENCES manufacture.stock_transfers(id) ON DELETE CASCADE,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  latitude DECIMAL(10,7) NOT NULL,
  longitude DECIMAL(10,7) NOT NULL,
  accuracy_m DECIMAL(8,2),
  source VARCHAR(30) NOT NULL DEFAULT 'DRIVER_WEB'
);

CREATE INDEX IF NOT EXISTS stock_transfer_location_pings_transfer_idx
  ON manufacture.stock_transfer_location_pings (tenant_id, transfer_id, recorded_at DESC);
