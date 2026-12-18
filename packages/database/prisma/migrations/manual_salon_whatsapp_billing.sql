-- Salon WhatsApp API + print format settings
ALTER TABLE salon.salon_settings
  ADD COLUMN IF NOT EXISTS whatsapp_enabled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS whatsapp_provider VARCHAR(50) DEFAULT 'META_CLOUD',
  ADD COLUMN IF NOT EXISTS whatsapp_phone_number_id VARCHAR(100),
  ADD COLUMN IF NOT EXISTS whatsapp_business_account_id VARCHAR(100),
  ADD COLUMN IF NOT EXISTS whatsapp_access_token TEXT,
  ADD COLUMN IF NOT EXISTS whatsapp_api_version VARCHAR(20) DEFAULT 'v21.0',
  ADD COLUMN IF NOT EXISTS whatsapp_invoice_template TEXT,
  ADD COLUMN IF NOT EXISTS default_bill_format VARCHAR(20) DEFAULT 'A4';

UPDATE salon.salon_settings
SET whatsapp_invoice_template = COALESCE(
  whatsapp_invoice_template,
  'Hello {{clientName}}, thank you for visiting {{salonName}}!

Invoice: {{invoiceNo}}
Date: {{date}}
Total: ₹{{total}}
CGST: ₹{{cgst}} | SGST: ₹{{sgst}}

{{lines}}

Payment: {{paymentMethod}}'
)
WHERE whatsapp_invoice_template IS NULL;
