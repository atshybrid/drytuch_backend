ALTER TABLE manufacture.cash_book_entries
  ADD COLUMN IF NOT EXISTS ledger_tag VARCHAR(32),
  ADD COLUMN IF NOT EXISTS counter_session_id UUID;

CREATE INDEX IF NOT EXISTS cash_book_entries_tenant_counter_session_idx
  ON manufacture.cash_book_entries (tenant_id, counter_session_id);

CREATE INDEX IF NOT EXISTS cash_book_entries_tenant_ledger_tag_idx
  ON manufacture.cash_book_entries (tenant_id, ledger_tag);
