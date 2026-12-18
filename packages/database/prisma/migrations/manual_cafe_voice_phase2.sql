-- Phase 2: voice session disambiguation + command undo metadata
ALTER TABLE cafe.cafe_voice_cart_sessions
  ADD COLUMN IF NOT EXISTS pending_query VARCHAR(200),
  ADD COLUMN IF NOT EXISTS pending_candidates_json JSONB;

ALTER TABLE cafe.cafe_voice_command_receipts
  ADD COLUMN IF NOT EXISTS undo_snapshot JSONB,
  ADD COLUMN IF NOT EXISTS undone_at TIMESTAMPTZ;

CREATE INDEX IF NOT EXISTS cafe_voice_command_receipts_session_created_idx
  ON cafe.cafe_voice_command_receipts (session_id, created_at DESC);
