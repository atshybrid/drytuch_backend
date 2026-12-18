-- Cafe-only schema updates (does not touch other industries). Idempotent where possible.
-- Run from repo root: pnpm --filter @gumasta/database db:apply-cafe-migrations

-- Per-employee counter shift
ALTER TABLE cafe.cafe_cash_sessions
  ADD COLUMN IF NOT EXISTS operator_user_id UUID;

UPDATE cafe.cafe_cash_sessions
SET operator_user_id = COALESCE(opened_by, closed_by)
WHERE operator_user_id IS NULL;

UPDATE cafe.cafe_cash_sessions s
SET operator_user_id = (
  SELECT u.id FROM identity.users u
  WHERE u.tenant_id = s.tenant_id AND u.deleted_at IS NULL
  ORDER BY u.created_at ASC LIMIT 1
)
WHERE operator_user_id IS NULL;

ALTER TABLE cafe.cafe_cash_sessions
  ALTER COLUMN operator_user_id SET NOT NULL;

DROP INDEX IF EXISTS cafe.cafe_cash_sessions_tenant_id_business_date_key;

CREATE UNIQUE INDEX IF NOT EXISTS cafe_cash_sessions_tenant_date_operator_key
  ON cafe.cafe_cash_sessions (tenant_id, business_date, operator_user_id);

CREATE INDEX IF NOT EXISTS cafe_cash_sessions_operator_idx
  ON cafe.cafe_cash_sessions (tenant_id, operator_user_id, status);

-- Bill attribution per operator shift
ALTER TABLE cafe.cafe_bills
  ADD COLUMN IF NOT EXISTS billed_by_user_id UUID,
  ADD COLUMN IF NOT EXISTS cash_session_id UUID;

CREATE INDEX IF NOT EXISTS cafe_bills_billed_by_idx
  ON cafe.cafe_bills (tenant_id, billed_by_user_id, created_at);

CREATE INDEX IF NOT EXISTS cafe_bills_cash_session_idx
  ON cafe.cafe_bills (cash_session_id);
