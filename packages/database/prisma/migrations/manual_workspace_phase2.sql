-- Workspace Phase 2 — Lessees, Leases, Documents
-- Run: psql $DATABASE_URL -f packages/database/prisma/migrations/manual_workspace_phase2.sql

DO $$ BEGIN
  CREATE TYPE workspace."WorkspaceLesseeType" AS ENUM ('B2B', 'B2C');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE workspace."WorkspaceLeaseStatus" AS ENUM ('DRAFT', 'ACTIVE', 'EXPIRED', 'TERMINATED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE workspace."WorkspaceLeaseDocType" AS ENUM ('AGREEMENT', 'AMENDMENT', 'KYC', 'OTHER');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS workspace.workspace_lessees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  lessee_type workspace."WorkspaceLesseeType" NOT NULL DEFAULT 'B2B',
  name VARCHAR(200) NOT NULL,
  company_name VARCHAR(200),
  contact_person VARCHAR(150),
  mobile VARCHAR(15) NOT NULL,
  email VARCHAR(255),
  gstin VARCHAR(15),
  pan VARCHAR(10),
  billing_address TEXT,
  city VARCHAR(100),
  state VARCHAR(100),
  pincode VARCHAR(10),
  notes TEXT,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  deleted_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS workspace_lessees_tenant_type_idx
  ON workspace.workspace_lessees (tenant_id, lessee_type);
CREATE INDEX IF NOT EXISTS workspace_lessees_tenant_name_idx
  ON workspace.workspace_lessees (tenant_id, name);

CREATE TABLE IF NOT EXISTS workspace.workspace_leases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  lease_no VARCHAR(50) NOT NULL,
  lessee_id UUID NOT NULL REFERENCES workspace.workspace_lessees(id),
  unit_id UUID NOT NULL REFERENCES workspace.workspace_units(id),
  status workspace."WorkspaceLeaseStatus" NOT NULL DEFAULT 'DRAFT',
  start_date DATE NOT NULL,
  end_date DATE,
  area_sft DECIMAL(10, 2) NOT NULL,
  rent_per_sft DECIMAL(12, 2) NOT NULL,
  maintenance_mode workspace."WorkspaceMaintenanceMode" NOT NULL DEFAULT 'PER_SFT',
  maintenance_per_sft DECIMAL(12, 2) NOT NULL DEFAULT 0,
  maintenance_lumpsum DECIMAL(12, 2) NOT NULL DEFAULT 0,
  power_billing_mode workspace."WorkspacePowerBillingMode" NOT NULL DEFAULT 'PER_UNIT',
  power_unit_rate DECIMAL(12, 2) NOT NULL DEFAULT 0,
  power_monthly_flat DECIMAL(12, 2) NOT NULL DEFAULT 0,
  security_deposit DECIMAL(12, 2) NOT NULL DEFAULT 0,
  escalation_pct DECIMAL(5, 2),
  terms_html TEXT,
  signed_at TIMESTAMPTZ,
  activated_at TIMESTAMPTZ,
  terminated_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, lease_no)
);

CREATE INDEX IF NOT EXISTS workspace_leases_tenant_status_idx
  ON workspace.workspace_leases (tenant_id, status);
CREATE INDEX IF NOT EXISTS workspace_leases_lessee_idx
  ON workspace.workspace_leases (lessee_id);
CREATE INDEX IF NOT EXISTS workspace_leases_unit_idx
  ON workspace.workspace_leases (unit_id);

CREATE TABLE IF NOT EXISTS workspace.workspace_lease_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  lease_id UUID NOT NULL REFERENCES workspace.workspace_leases(id) ON DELETE CASCADE,
  doc_type workspace."WorkspaceLeaseDocType" NOT NULL DEFAULT 'AGREEMENT',
  file_name VARCHAR(255) NOT NULL,
  file_url VARCHAR(500) NOT NULL,
  mime_type VARCHAR(100),
  file_size INT,
  notes TEXT,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS workspace_lease_documents_lease_idx
  ON workspace.workspace_lease_documents (lease_id);
