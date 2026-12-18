-- White-label manufacturing ERP host → tenant (manufacture.settings.custom_domain)
ALTER TABLE manufacture.settings
  ADD COLUMN IF NOT EXISTS custom_domain VARCHAR(255);

CREATE UNIQUE INDEX IF NOT EXISTS settings_custom_domain_key
  ON manufacture.settings (custom_domain)
  WHERE custom_domain IS NOT NULL;
