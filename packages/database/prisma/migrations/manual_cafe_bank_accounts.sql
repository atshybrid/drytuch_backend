-- Cafe bank account master + per-account ledger linkage

CREATE TABLE IF NOT EXISTS cafe.cafe_bank_accounts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  label VARCHAR(120) NOT NULL,
  bank_name VARCHAR(120) NOT NULL,
  account_no VARCHAR(40),
  ifsc VARCHAR(20),
  branch VARCHAR(120),
  account_holder VARCHAR(120),
  upi_id VARCHAR(100),
  is_default BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS cafe_bank_accounts_tenant_active_idx
  ON cafe.cafe_bank_accounts (tenant_id, is_active);

ALTER TABLE cafe.cafe_treasury_ledger_entries
  ADD COLUMN IF NOT EXISTS bank_account_id UUID;

CREATE INDEX IF NOT EXISTS cafe_treasury_ledger_bank_account_idx
  ON cafe.cafe_treasury_ledger_entries (tenant_id, bank_account_id);

ALTER TABLE cafe.cafe_bank_deposits
  ADD COLUMN IF NOT EXISTS bank_account_id UUID;

ALTER TABLE cafe.cafe_expenses
  ADD COLUMN IF NOT EXISTS bank_account_id UUID;

ALTER TYPE cafe."CafeTreasuryEntryType" ADD VALUE IF NOT EXISTS 'UPI_SALE';
ALTER TYPE cafe."CafeTreasuryEntryType" ADD VALUE IF NOT EXISTS 'CARD_SALE';
ALTER TYPE cafe."CafeTreasuryEntryType" ADD VALUE IF NOT EXISTS 'EXPENSE_BANK';
