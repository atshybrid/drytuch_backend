-- Fleet vehicles, odometer logs, maintenance (manufacture schema)
-- Run: psql $DATABASE_URL -f packages/database/prisma/migrations/manual_fleet_vehicles.sql

DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureFleetVehicleType" AS ENUM ('BIKE', 'CAR', 'VAN', 'TRUCK', 'OTHER');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureFleetFuelType" AS ENUM ('PETROL', 'DIESEL', 'CNG', 'EV', 'OTHER');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureFleetVehicleStatus" AS ENUM ('ACTIVE', 'IN_SERVICE', 'RETIRED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureFleetOdometerReadingType" AS ENUM ('DAY_START', 'DAY_END', 'TRIP_START', 'TRIP_END', 'MAINTENANCE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureFleetOdometerLogStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'FLAGGED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS manufacture.fleet_vehicles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  registration_no VARCHAR(20) NOT NULL,
  nickname VARCHAR(120),
  vehicle_type manufacture."ManufactureFleetVehicleType" NOT NULL DEFAULT 'CAR',
  fuel_type manufacture."ManufactureFleetFuelType" NOT NULL DEFAULT 'PETROL',
  status manufacture."ManufactureFleetVehicleStatus" NOT NULL DEFAULT 'ACTIVE',
  primary_retail_branch_id UUID REFERENCES manufacture.retail_branches(id) ON DELETE SET NULL,
  legal_entity_id UUID,
  current_odometer_km INT NOT NULL DEFAULT 0,
  max_daily_km INT NOT NULL DEFAULT 500,
  odometer_photo_required BOOLEAN NOT NULL DEFAULT true,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID,
  UNIQUE (tenant_id, registration_no)
);

CREATE INDEX fleet_vehicles_tenant_status ON manufacture.fleet_vehicles (tenant_id, status);
CREATE INDEX fleet_vehicles_tenant_branch ON manufacture.fleet_vehicles (tenant_id, primary_retail_branch_id);

CREATE TABLE IF NOT EXISTS manufacture.fleet_vehicle_branches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  vehicle_id UUID NOT NULL REFERENCES manufacture.fleet_vehicles(id) ON DELETE CASCADE,
  retail_branch_id UUID NOT NULL REFERENCES manufacture.retail_branches(id) ON DELETE CASCADE,
  is_primary BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (vehicle_id, retail_branch_id)
);

CREATE INDEX fleet_vehicle_branches_tenant_branch ON manufacture.fleet_vehicle_branches (tenant_id, retail_branch_id);

CREATE TABLE IF NOT EXISTS manufacture.fleet_odometer_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  vehicle_id UUID NOT NULL REFERENCES manufacture.fleet_vehicles(id) ON DELETE CASCADE,
  retail_branch_id UUID NOT NULL REFERENCES manufacture.retail_branches(id) ON DELETE CASCADE,
  logged_by_user_id UUID,
  log_date DATE NOT NULL,
  reading_type manufacture."ManufactureFleetOdometerReadingType" NOT NULL,
  odometer_km INT NOT NULL,
  photo_url VARCHAR(500) NOT NULL,
  ocr_raw_text TEXT,
  ocr_confidence NUMERIC(5, 4),
  ocr_engine VARCHAR(40),
  capture_lat NUMERIC(10, 7),
  capture_lng NUMERIC(10, 7),
  capture_at TIMESTAMPTZ,
  status manufacture."ManufactureFleetOdometerLogStatus" NOT NULL DEFAULT 'PENDING',
  flags TEXT[] NOT NULL DEFAULT '{}',
  review_note VARCHAR(500),
  reviewed_by_user_id UUID,
  reviewed_at TIMESTAMPTZ,
  stock_transfer_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (vehicle_id, log_date, reading_type)
);

CREATE INDEX fleet_odometer_logs_tenant_branch_date ON manufacture.fleet_odometer_logs (tenant_id, retail_branch_id, log_date);
CREATE INDEX fleet_odometer_logs_tenant_status ON manufacture.fleet_odometer_logs (tenant_id, status);

CREATE TABLE IF NOT EXISTS manufacture.fleet_maintenance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  vehicle_id UUID NOT NULL REFERENCES manufacture.fleet_vehicles(id) ON DELETE CASCADE,
  service_date DATE NOT NULL,
  odometer_km INT NOT NULL,
  vendor_name VARCHAR(255),
  description TEXT,
  amount_inr NUMERIC(14, 2),
  next_due_km INT,
  next_due_date DATE,
  invoice_doc_url VARCHAR(500),
  odometer_photo_url VARCHAR(500),
  logged_by_user_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX fleet_maintenance_tenant_vehicle ON manufacture.fleet_maintenance (tenant_id, vehicle_id, service_date);

ALTER TABLE manufacture.stock_transfers
  ADD COLUMN IF NOT EXISTS fleet_vehicle_id UUID REFERENCES manufacture.fleet_vehicles(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS stock_transfers_fleet_vehicle ON manufacture.stock_transfers (tenant_id, fleet_vehicle_id);

-- Field rep ↔ vehicle (also in manual_field_rep.sql; kept here so fleet-only installs work)
CREATE TABLE IF NOT EXISTS manufacture.fleet_vehicle_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  vehicle_id UUID NOT NULL REFERENCES manufacture.fleet_vehicles(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES manufacture.employees(id) ON DELETE CASCADE,
  is_primary BOOLEAN NOT NULL DEFAULT true,
  active_from DATE NOT NULL DEFAULT CURRENT_DATE,
  active_to DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID,
  UNIQUE (tenant_id, employee_id, vehicle_id)
);

CREATE INDEX IF NOT EXISTS fleet_vehicle_assignments_employee ON manufacture.fleet_vehicle_assignments (tenant_id, employee_id);
