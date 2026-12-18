ALTER TABLE workspace.workspace_settings ADD COLUMN IF NOT EXISTS invoice_signature_url VARCHAR(500);
ALTER TABLE workspace.workspace_settings ADD COLUMN IF NOT EXISTS invoice_stamp_url VARCHAR(500);
ALTER TABLE workspace.workspace_settings ADD COLUMN IF NOT EXISTS authorized_signatory_name VARCHAR(150);
