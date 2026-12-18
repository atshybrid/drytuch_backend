-- Workspace Phase 3 — Invoices, lines, payments
-- Run: psql $DATABASE_URL -f packages/database/prisma/migrations/manual_workspace_phase3.sql

DO $$ BEGIN
  CREATE TYPE workspace."WorkspaceInvoiceStatus" AS ENUM ('DRAFT', 'ISSUED', 'PAID', 'PARTIAL', 'OVERDUE', 'VOID');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE workspace."WorkspacePaymentMethod" AS ENUM ('CASH', 'UPI', 'NEFT', 'CHEQUE', 'CARD');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE workspace."WorkspaceInvoiceLineType" AS ENUM ('RENT', 'MAINTENANCE', 'POWER', 'OTHER');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS workspace.workspace_invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  invoice_no VARCHAR(50) NOT NULL,
  lease_id UUID NOT NULL REFERENCES workspace.workspace_leases(id),
  lessee_id UUID NOT NULL REFERENCES workspace.workspace_lessees(id),
  billing_month VARCHAR(7) NOT NULL,
  period_from DATE NOT NULL,
  period_to DATE NOT NULL,
  invoice_kind workspace."WorkspaceLesseeType" NOT NULL,
  status workspace."WorkspaceInvoiceStatus" NOT NULL DEFAULT 'DRAFT',
  due_date DATE NOT NULL,
  lessor_name VARCHAR(255) NOT NULL,
  lessor_gstin VARCHAR(15),
  lessor_address TEXT,
  lessor_state VARCHAR(100),
  lessee_name VARCHAR(200) NOT NULL,
  lessee_gstin VARCHAR(15),
  lessee_pan VARCHAR(10),
  lessee_address TEXT,
  lessee_state VARCHAR(100),
  lessee_mobile VARCHAR(15),
  place_of_supply VARCHAR(100),
  subtotal DECIMAL(12, 2) NOT NULL,
  taxable_amount DECIMAL(12, 2) NOT NULL,
  cgst_amount DECIMAL(12, 2) NOT NULL DEFAULT 0,
  sgst_amount DECIMAL(12, 2) NOT NULL DEFAULT 0,
  igst_amount DECIMAL(12, 2) NOT NULL DEFAULT 0,
  total DECIMAL(12, 2) NOT NULL,
  amount_paid DECIMAL(12, 2) NOT NULL DEFAULT 0,
  balance_due DECIMAL(12, 2) NOT NULL DEFAULT 0,
  unit_no VARCHAR(50),
  building_name VARCHAR(150),
  notes TEXT,
  issued_at TIMESTAMPTZ,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (tenant_id, invoice_no),
  UNIQUE (tenant_id, lease_id, billing_month)
);

CREATE INDEX IF NOT EXISTS workspace_invoices_tenant_status_idx
  ON workspace.workspace_invoices (tenant_id, status);
CREATE INDEX IF NOT EXISTS workspace_invoices_tenant_month_idx
  ON workspace.workspace_invoices (tenant_id, billing_month);
CREATE INDEX IF NOT EXISTS workspace_invoices_due_idx
  ON workspace.workspace_invoices (tenant_id, due_date);

CREATE TABLE IF NOT EXISTS workspace.workspace_invoice_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  invoice_id UUID NOT NULL REFERENCES workspace.workspace_invoices(id) ON DELETE CASCADE,
  line_type workspace."WorkspaceInvoiceLineType" NOT NULL,
  description VARCHAR(255) NOT NULL,
  sac_code VARCHAR(20),
  quantity DECIMAL(12, 2) NOT NULL,
  unit_label VARCHAR(20) NOT NULL DEFAULT 'SFT',
  unit_price DECIMAL(12, 2) NOT NULL,
  gst_percent DECIMAL(5, 2) NOT NULL,
  taxable DECIMAL(12, 2) NOT NULL,
  cgst DECIMAL(12, 2) NOT NULL DEFAULT 0,
  sgst DECIMAL(12, 2) NOT NULL DEFAULT 0,
  igst DECIMAL(12, 2) NOT NULL DEFAULT 0,
  line_total DECIMAL(12, 2) NOT NULL
);

CREATE INDEX IF NOT EXISTS workspace_invoice_lines_invoice_idx
  ON workspace.workspace_invoice_lines (invoice_id);

CREATE TABLE IF NOT EXISTS workspace.workspace_payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  invoice_id UUID NOT NULL REFERENCES workspace.workspace_invoices(id) ON DELETE CASCADE,
  amount DECIMAL(12, 2) NOT NULL,
  method workspace."WorkspacePaymentMethod" NOT NULL,
  reference VARCHAR(100),
  paid_at TIMESTAMPTZ NOT NULL,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS workspace_payments_invoice_idx
  ON workspace.workspace_payments (invoice_id);
