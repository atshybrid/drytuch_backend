-- Phase 5: Bank details & invoice branding on workspace settings
-- Run: psql $DATABASE_URL -f packages/database/prisma/migrations/manual_workspace_phase5.sql

ALTER TABLE workspace.workspace_settings
  ADD COLUMN IF NOT EXISTS bank_name VARCHAR(150),
  ADD COLUMN IF NOT EXISTS bank_account_no VARCHAR(30),
  ADD COLUMN IF NOT EXISTS bank_ifsc VARCHAR(20),
  ADD COLUMN IF NOT EXISTS bank_branch VARCHAR(150),
  ADD COLUMN IF NOT EXISTS upi_id VARCHAR(100),
  ADD COLUMN IF NOT EXISTS invoice_footer_note TEXT,
  ADD COLUMN IF NOT EXISTS invoice_terms_note TEXT;
