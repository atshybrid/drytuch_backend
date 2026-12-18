-- Fleet vehicle profile photo (run once on active DATABASE_URL)
ALTER TABLE manufacture.fleet_vehicles
  ADD COLUMN IF NOT EXISTS photo_url VARCHAR(500);
