ALTER TABLE cafe.cafe_bills
  ADD COLUMN IF NOT EXISTS billed_by_user_id UUID,
  ADD COLUMN IF NOT EXISTS cash_session_id UUID;

CREATE INDEX IF NOT EXISTS cafe_bills_billed_by_idx
  ON cafe.cafe_bills (tenant_id, billed_by_user_id, created_at);

CREATE INDEX IF NOT EXISTS cafe_bills_cash_session_idx
  ON cafe.cafe_bills (cash_session_id);
