-- Workspace / Office Lease & Rent — Phase 1
-- Run: psql $DATABASE_URL -f packages/database/prisma/migrations/manual_workspace_phase1.sql

CREATE SCHEMA IF NOT EXISTS workspace;

DO $$ BEGIN
  CREATE TYPE workspace."WorkspaceUnitType" AS ENUM ('CABIN', 'DESK', 'OPEN_SEAT', 'MEETING_ROOM', 'WAREHOUSE');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE workspace."WorkspaceUnitStatus" AS ENUM ('VACANT', 'OCCUPIED', 'MAINTENANCE', 'RESERVED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE workspace."WorkspaceMaintenanceMode" AS ENUM ('PER_SFT', 'LUMPSUM');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE workspace."WorkspacePowerBillingMode" AS ENUM ('PER_UNIT', 'MONTHLY_FLAT');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS workspace.workspace_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL UNIQUE,
  property_name VARCHAR(255) NOT NULL,
  slug VARCHAR(100) NOT NULL UNIQUE,
  custom_domain VARCHAR(255) UNIQUE,
  tagline VARCHAR(255),
  description TEXT,
  phone VARCHAR(20),
  email VARCHAR(255),
  address TEXT,
  city VARCHAR(100),
  state VARCHAR(100),
  pincode VARCHAR(10),
  gstin VARCHAR(15),
  pan VARCHAR(10),
  logo_url VARCHAR(500),
  primary_color VARCHAR(20),
  accent_color VARCHAR(20),
  invoice_prefix VARCHAR(10) NOT NULL DEFAULT 'WR',
  invoice_due_day INT NOT NULL DEFAULT 5,
  default_bill_format VARCHAR(20) NOT NULL DEFAULT 'A4',
  whatsapp_number VARCHAR(20),
  whatsapp_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS workspace_settings_slug_idx ON workspace.workspace_settings (slug);

CREATE TABLE IF NOT EXISTS workspace.workspace_buildings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  name VARCHAR(150) NOT NULL,
  address TEXT,
  city VARCHAR(100),
  state VARCHAR(100),
  pincode VARCHAR(10),
  floors INT NOT NULL DEFAULT 1,
  sort_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS workspace_buildings_tenant_active_idx
  ON workspace.workspace_buildings (tenant_id, is_active);

CREATE TABLE IF NOT EXISTS workspace.workspace_units (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  building_id UUID NOT NULL REFERENCES workspace.workspace_buildings(id),
  unit_no VARCHAR(50) NOT NULL,
  floor INT NOT NULL DEFAULT 1,
  unit_type workspace."WorkspaceUnitType" NOT NULL DEFAULT 'CABIN',
  area_sft DECIMAL(10, 2) NOT NULL,
  status workspace."WorkspaceUnitStatus" NOT NULL DEFAULT 'VACANT',
  rent_per_sft DECIMAL(12, 2) NOT NULL DEFAULT 0,
  maintenance_mode workspace."WorkspaceMaintenanceMode" NOT NULL DEFAULT 'PER_SFT',
  maintenance_per_sft DECIMAL(12, 2) NOT NULL DEFAULT 0,
  maintenance_lumpsum DECIMAL(12, 2) NOT NULL DEFAULT 0,
  power_billing_mode workspace."WorkspacePowerBillingMode" NOT NULL DEFAULT 'PER_UNIT',
  power_unit_rate DECIMAL(12, 2) NOT NULL DEFAULT 0,
  power_monthly_flat DECIMAL(12, 2) NOT NULL DEFAULT 0,
  meter_no VARCHAR(50),
  notes TEXT,
  sort_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ,
  UNIQUE (tenant_id, building_id, unit_no)
);

CREATE INDEX IF NOT EXISTS workspace_units_tenant_status_idx
  ON workspace.workspace_units (tenant_id, status);
CREATE INDEX IF NOT EXISTS workspace_units_building_idx
  ON workspace.workspace_units (building_id);
