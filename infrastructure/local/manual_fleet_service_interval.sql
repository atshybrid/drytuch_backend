-- Service reminder: km interval per vehicle (daily odometer readings vs last service)
ALTER TABLE manufacture.fleet_vehicles
  ADD COLUMN IF NOT EXISTS service_interval_km INT NOT NULL DEFAULT 10000;
