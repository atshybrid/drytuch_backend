-- Separate lease vs power invoices per month + invoice category enum
-- Run: psql $DATABASE_URL -f packages/database/prisma/migrations/manual_workspace_invoice_category.sql

DO $$ BEGIN
  CREATE TYPE workspace.workspace_invoice_category AS ENUM ('LEASE', 'POWER');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE workspace.workspace_invoices
  ADD COLUMN IF NOT EXISTS invoice_category workspace.workspace_invoice_category NOT NULL DEFAULT 'LEASE';

-- Drop old unique if present and add composite unique with category
ALTER TABLE workspace.workspace_invoices
  DROP CONSTRAINT IF EXISTS workspace_invoices_tenant_id_lease_id_billing_month_key;

CREATE UNIQUE INDEX IF NOT EXISTS workspace_invoices_tenant_lease_month_category_key
  ON workspace.workspace_invoices (tenant_id, lease_id, billing_month, invoice_category);
