-- Workspace financial reporter: building landlord fields + expense ledger
-- Run: psql $DATABASE_URL -f packages/database/prisma/migrations/manual_workspace_financial.sql

CREATE TYPE workspace.workspace_building_ownership AS ENUM ('OWNED', 'LEASED');

CREATE TYPE workspace.workspace_expense_category AS ENUM (
  'SALARY',
  'MAINTENANCE',
  'LANDLORD_RENT',
  'UTILITIES',
  'ADMIN',
  'OTHER'
);

ALTER TABLE workspace.workspace_buildings
  ADD COLUMN IF NOT EXISTS ownership_type workspace.workspace_building_ownership NOT NULL DEFAULT 'OWNED',
  ADD COLUMN IF NOT EXISTS landlord_name VARCHAR(200),
  ADD COLUMN IF NOT EXISTS landlord_gstin VARCHAR(15),
  ADD COLUMN IF NOT EXISTS landlord_monthly_rent DECIMAL(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS landlord_gst_percent DECIMAL(5, 2) NOT NULL DEFAULT 18,
  ADD COLUMN IF NOT EXISTS landlord_issues_gst_invoice BOOLEAN NOT NULL DEFAULT TRUE;

CREATE TABLE IF NOT EXISTS workspace.workspace_expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  category workspace.workspace_expense_category NOT NULL,
  building_id UUID REFERENCES workspace.workspace_buildings(id),
  description VARCHAR(255) NOT NULL,
  vendor_name VARCHAR(200),
  vendor_gstin VARCHAR(15),
  taxable_amount DECIMAL(12, 2) NOT NULL DEFAULT 0,
  cgst_amount DECIMAL(12, 2) NOT NULL DEFAULT 0,
  sgst_amount DECIMAL(12, 2) NOT NULL DEFAULT 0,
  igst_amount DECIMAL(12, 2) NOT NULL DEFAULT 0,
  total DECIMAL(12, 2) NOT NULL,
  payment_method VARCHAR(20),
  reference VARCHAR(100),
  expense_date TIMESTAMPTZ NOT NULL,
  billing_month VARCHAR(7),
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS workspace_expenses_tenant_date_idx
  ON workspace.workspace_expenses (tenant_id, expense_date);
CREATE INDEX IF NOT EXISTS workspace_expenses_tenant_category_idx
  ON workspace.workspace_expenses (tenant_id, category);
CREATE INDEX IF NOT EXISTS workspace_expenses_tenant_month_idx
  ON workspace.workspace_expenses (tenant_id, billing_month);
