-- HRM geo: factory geofence config + sales field route location logs

ALTER TABLE manufacture.settings
  ADD COLUMN IF NOT EXISTS hrm_config JSONB NOT NULL DEFAULT '{}';

DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureFieldPingType" AS ENUM ('CHECK_IN', 'VISIT', 'CHECK_OUT');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS manufacture.field_location_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  employee_id UUID NOT NULL REFERENCES manufacture.employees(id) ON DELETE CASCADE,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  latitude DECIMAL(10,7) NOT NULL,
  longitude DECIMAL(10,7) NOT NULL,
  accuracy_m DECIMAL(8,2),
  photo_url VARCHAR(500),
  visit_note VARCHAR(200),
  ping_type manufacture."ManufactureFieldPingType" NOT NULL DEFAULT 'VISIT',
  created_by UUID
);

CREATE INDEX IF NOT EXISTS field_location_logs_tenant_employee_recorded_idx
  ON manufacture.field_location_logs (tenant_id, employee_id, recorded_at DESC);
