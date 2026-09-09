-- GST-compliant sales scheme reward ledger types & audit fields
-- Run: psql "$DATABASE_URL" -f packages/database/prisma/migrations/manual_scheme_reward_gst.sql

ALTER TYPE manufacture."ManufactureLedgerEntryType" ADD VALUE IF NOT EXISTS 'SCHEME_REWARD_EARNED';
ALTER TYPE manufacture."ManufactureLedgerEntryType" ADD VALUE IF NOT EXISTS 'SCHEME_REWARD_USED';
ALTER TYPE manufacture."ManufactureLedgerEntryType" ADD VALUE IF NOT EXISTS 'SCHEME_REWARD_EXPIRED';
ALTER TYPE manufacture."ManufactureLedgerEntryType" ADD VALUE IF NOT EXISTS 'SCHEME_REWARD_CANCELLED';

ALTER TABLE manufacture.credit_notes
  ADD COLUMN IF NOT EXISTS reward_kind varchar(30) NOT NULL DEFAULT 'SCHEME_COMMERCIAL',
  ADD COLUMN IF NOT EXISTS source_bill_ids jsonb NOT NULL DEFAULT '[]'::jsonb;

ALTER TABLE manufacture.scheme_progress
  ADD COLUMN IF NOT EXISTS source_bill_ids jsonb NOT NULL DEFAULT '[]'::jsonb;

COMMENT ON COLUMN manufacture.credit_notes.reward_kind IS
  'SCHEME_COMMERCIAL = post-invoice commercial benefit; GST adjustment is always 0';
COMMENT ON COLUMN manufacture.credit_notes.source_bill_ids IS
  'Qualifying supply bill UUIDs that contributed to earning this reward';
