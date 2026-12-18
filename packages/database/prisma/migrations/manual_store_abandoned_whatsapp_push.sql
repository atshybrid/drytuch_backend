-- Abandoned checkout WhatsApp + admin Web Push
ALTER TABLE ecommerce.store_settings
  ADD COLUMN IF NOT EXISTS whatsapp_abandoned_enabled BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE ecommerce.store_settings
  ADD COLUMN IF NOT EXISTS whatsapp_abandoned_delay_minutes INTEGER NOT NULL DEFAULT 30;

ALTER TABLE ecommerce.store_orders
  ADD COLUMN IF NOT EXISTS abandoned_whatsapp_sent_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS ecommerce.store_admin_push_subscriptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  endpoint VARCHAR(500) NOT NULL UNIQUE,
  p256dh VARCHAR(255) NOT NULL,
  auth VARCHAR(255) NOT NULL,
  user_agent VARCHAR(500),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS store_admin_push_subscriptions_tenant_id_idx
  ON ecommerce.store_admin_push_subscriptions (tenant_id);
