ALTER TABLE manufacture.fleet_vehicles
  ADD COLUMN IF NOT EXISTS service_interval_km INT NOT NULL DEFAULT 10000;
