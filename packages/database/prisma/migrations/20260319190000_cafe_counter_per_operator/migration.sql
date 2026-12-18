-- Per-employee counter shift (biller / manager each own session per IST day)
ALTER TABLE cafe.cafe_cash_sessions
  ADD COLUMN IF NOT EXISTS operator_user_id UUID;

UPDATE cafe.cafe_cash_sessions
SET operator_user_id = COALESCE(opened_by, closed_by)
WHERE operator_user_id IS NULL;

-- Legacy rows without user: keep one cafe-wide row keyed to first opener on that date (best-effort)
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

CREATE UNIQUE INDEX cafe_cash_sessions_tenant_date_operator_key
  ON cafe.cafe_cash_sessions (tenant_id, business_date, operator_user_id);

CREATE INDEX cafe_cash_sessions_operator_idx
  ON cafe.cafe_cash_sessions (tenant_id, operator_user_id, status);
