-- Fleet vehicle compliance documents (RC, insurance, etc.)
-- Run: psql $DATABASE_URL -f packages/database/prisma/migrations/manual_fleet_vehicle_documents.sql

DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureFleetVehicleDocumentType" AS ENUM (
    'RC',
    'INSURANCE',
    'PUCC',
    'PERMIT',
    'FITNESS',
    'OTHER'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS manufacture.fleet_vehicle_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  vehicle_id uuid NOT NULL REFERENCES manufacture.fleet_vehicles(id) ON DELETE CASCADE,
  doc_type manufacture."ManufactureFleetVehicleDocumentType" NOT NULL,
  document_no varchar(80),
  issued_on date,
  expires_on date,
  file_url varchar(500),
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid
);

CREATE INDEX IF NOT EXISTS fleet_vehicle_documents_tenant_vehicle_idx
  ON manufacture.fleet_vehicle_documents (tenant_id, vehicle_id);
CREATE INDEX IF NOT EXISTS fleet_vehicle_documents_tenant_expires_idx
  ON manufacture.fleet_vehicle_documents (tenant_id, expires_on);
