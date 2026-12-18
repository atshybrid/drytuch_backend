-- Counter settlement ledger + treasury bank linkage (branch sales / cash ledger)

ALTER TABLE manufacture.retail_branch_counter_sessions
  ADD COLUMN IF NOT EXISTS cash_ledger_posted_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS manufacture.treasury_bank_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  label VARCHAR(120) NOT NULL,
  bank_name VARCHAR(120) NOT NULL,
  account_no VARCHAR(40),
  ifsc VARCHAR(20),
  branch VARCHAR(120),
  account_holder VARCHAR(120),
  upi_id VARCHAR(100),
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  linked_retail_branch_ids JSONB NOT NULL DEFAULT '[]',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS treasury_bank_accounts_tenant_active_idx
  ON manufacture.treasury_bank_accounts (tenant_id, is_active);

ALTER TABLE manufacture.cash_book_entries
  ADD COLUMN IF NOT EXISTS bank_account_id UUID;

ALTER TABLE manufacture.cash_transfers
  ADD COLUMN IF NOT EXISTS to_bank_account_id UUID;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'cash_book_entries_bank_account_id_fkey'
  ) THEN
    ALTER TABLE manufacture.cash_book_entries
      ADD CONSTRAINT cash_book_entries_bank_account_id_fkey
      FOREIGN KEY (bank_account_id) REFERENCES manufacture.treasury_bank_accounts(id)
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'cash_transfers_to_bank_account_id_fkey'
  ) THEN
    ALTER TABLE manufacture.cash_transfers
      ADD CONSTRAINT cash_transfers_to_bank_account_id_fkey
      FOREIGN KEY (to_bank_account_id) REFERENCES manufacture.treasury_bank_accounts(id)
      ON DELETE SET NULL ON UPDATE CASCADE;
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS cash_book_entries_tenant_bank_account_idx
  ON manufacture.cash_book_entries (tenant_id, bank_account_id);
