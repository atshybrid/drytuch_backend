ALTER TABLE cafe.cafe_settings
  ADD COLUMN IF NOT EXISTS attendance_geo_enabled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS attendance_latitude DECIMAL(10, 7),
  ADD COLUMN IF NOT EXISTS attendance_longitude DECIMAL(10, 7),
  ADD COLUMN IF NOT EXISTS attendance_geofence_radius_m INTEGER DEFAULT 100;

ALTER TABLE cafe.cafe_staff
  ADD COLUMN IF NOT EXISTS photo_url VARCHAR(500),
  ADD COLUMN IF NOT EXISTS face_descriptor_json JSONB;

ALTER TABLE cafe.cafe_staff_attendance
  ADD COLUMN IF NOT EXISTS check_in_lat DECIMAL(10, 7),
  ADD COLUMN IF NOT EXISTS check_in_lng DECIMAL(10, 7),
  ADD COLUMN IF NOT EXISTS check_out_lat DECIMAL(10, 7),
  ADD COLUMN IF NOT EXISTS check_out_lng DECIMAL(10, 7),
  ADD COLUMN IF NOT EXISTS face_match_score DECIMAL(5, 4);
