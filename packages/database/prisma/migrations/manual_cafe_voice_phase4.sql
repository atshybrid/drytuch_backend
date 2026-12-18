-- Phase 4: voice session finalize → CafeOrder (manual migration)
-- Run after manual_cafe_voice_billing.sql and manual_cafe_voice_phase2.sql

ALTER TYPE cafe."CafeVoiceCartSessionStatus" ADD VALUE IF NOT EXISTS 'FINALIZED';

ALTER TABLE cafe.cafe_voice_cart_sessions
  ADD COLUMN IF NOT EXISTS order_id UUID NULL,
  ADD COLUMN IF NOT EXISTS finalized_at TIMESTAMPTZ NULL;

CREATE UNIQUE INDEX IF NOT EXISTS cafe_voice_cart_sessions_order_id_key
  ON cafe.cafe_voice_cart_sessions (order_id)
  WHERE order_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS cafe.cafe_voice_finalize_receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  session_id UUID NOT NULL UNIQUE REFERENCES cafe.cafe_voice_cart_sessions(id) ON DELETE CASCADE,
  finalize_command_id VARCHAR(64) NOT NULL,
  order_id UUID NOT NULL,
  response_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT cafe_voice_finalize_receipts_session_command_key
    UNIQUE (session_id, finalize_command_id)
);

CREATE INDEX IF NOT EXISTS cafe_voice_finalize_receipts_tenant_created_idx
  ON cafe.cafe_voice_finalize_receipts (tenant_id, created_at);
