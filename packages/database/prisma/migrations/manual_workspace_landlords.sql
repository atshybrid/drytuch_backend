-- Landlord companies (multiple buildings under one landlord)
CREATE TABLE IF NOT EXISTS workspace.workspace_landlords (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  company_name VARCHAR(200) NOT NULL,
  gstin VARCHAR(15),
  pan VARCHAR(10),
  contact_name VARCHAR(150),
  mobile VARCHAR(15),
  email VARCHAR(255),
  address TEXT,
  monthly_rent DECIMAL(12, 2) NOT NULL DEFAULT 0,
  gst_percent DECIMAL(5, 2) NOT NULL DEFAULT 18,
  issues_gst_invoice BOOLEAN NOT NULL DEFAULT TRUE,
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);
CREATE INDEX IF NOT EXISTS workspace_landlords_tenant_idx ON workspace.workspace_landlords (tenant_id, is_active);
ALTER TABLE workspace.workspace_buildings ADD COLUMN IF NOT EXISTS landlord_id UUID REFERENCES workspace.workspace_landlords(id);
