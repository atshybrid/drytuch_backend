-- Counter session: how cash was released to branch ledger (prevents re-lump-settling itemized sales).
ALTER TABLE manufacture.retail_branch_counter_sessions
  ADD COLUMN IF NOT EXISTS cash_ledger_release_mode VARCHAR(24);
