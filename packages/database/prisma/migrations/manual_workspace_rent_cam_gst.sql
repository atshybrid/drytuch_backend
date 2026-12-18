-- Rent / CAM separate categories + cash-collection (GST exempt) flag
-- Run: psql $DATABASE_URL -f packages/database/prisma/migrations/manual_workspace_rent_cam_gst.sql

ALTER TYPE workspace.workspace_invoice_category ADD VALUE IF NOT EXISTS 'RENT';
ALTER TYPE workspace.workspace_invoice_category ADD VALUE IF NOT EXISTS 'MAINTENANCE';

ALTER TABLE workspace.workspace_invoices
  ADD COLUMN IF NOT EXISTS gst_exempt BOOLEAN NOT NULL DEFAULT false;
