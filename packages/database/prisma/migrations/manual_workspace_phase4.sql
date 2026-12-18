-- Phase 4: Workspace WhatsApp Meta credentials on settings
-- Run: psql $DATABASE_URL -f packages/database/prisma/migrations/manual_workspace_phase4.sql

ALTER TABLE workspace.workspace_settings
  ADD COLUMN IF NOT EXISTS whatsapp_phone_number_id VARCHAR(100),
  ADD COLUMN IF NOT EXISTS whatsapp_business_account_id VARCHAR(100),
  ADD COLUMN IF NOT EXISTS whatsapp_access_token TEXT,
  ADD COLUMN IF NOT EXISTS whatsapp_api_version VARCHAR(20) DEFAULT 'v21.0';
