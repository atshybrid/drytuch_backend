-- Phase 4.1: settlement idempotency (manual migration)
-- Run after manual_cafe_voice_phase4.sql

CREATE TABLE IF NOT EXISTS cafe.cafe_order_settle_receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  order_id UUID NOT NULL,
  settle_command_id VARCHAR(64) NOT NULL,
  response_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT cafe_order_settle_receipts_order_command_key
    UNIQUE (order_id, settle_command_id)
);

CREATE INDEX IF NOT EXISTS cafe_order_settle_receipts_tenant_created_idx
  ON cafe.cafe_order_settle_receipts (tenant_id, created_at);
