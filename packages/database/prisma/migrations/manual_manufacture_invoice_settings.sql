-- Manufacturing invoice / billing print settings (additive)
ALTER TABLE manufacture.settings
  ADD COLUMN IF NOT EXISTS logo_url VARCHAR(500),
  ADD COLUMN IF NOT EXISTS invoice_stamp_url VARCHAR(500),
  ADD COLUMN IF NOT EXISTS invoice_signature_url VARCHAR(500),
  ADD COLUMN IF NOT EXISTS authorized_signatory_name VARCHAR(120),
  ADD COLUMN IF NOT EXISTS invoice_terms_note TEXT,
  ADD COLUMN IF NOT EXISTS invoice_footer_note TEXT,
  ADD COLUMN IF NOT EXISTS bank_branch VARCHAR(120),
  ADD COLUMN IF NOT EXISTS bank_upi VARCHAR(100),
  ADD COLUMN IF NOT EXISTS bank_account_holder VARCHAR(120),
  ADD COLUMN IF NOT EXISTS invoice_config JSONB NOT NULL DEFAULT '{}'::jsonb;
