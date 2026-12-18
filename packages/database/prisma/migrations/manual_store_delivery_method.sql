-- Same-day delivery + order lifecycle fields (idempotent). Applied by deploy after db push.
DO $$ BEGIN
  CREATE TYPE ecommerce."StoreDeliveryMethod" AS ENUM ('STANDARD', 'SAME_DAY');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE ecommerce.store_orders
  ADD COLUMN IF NOT EXISTS delivery_method ecommerce."StoreDeliveryMethod" NOT NULL DEFAULT 'STANDARD',
  ADD COLUMN IF NOT EXISTS courier_provider varchar(30),
  ADD COLUMN IF NOT EXISTS courier_order_id varchar(100),
  ADD COLUMN IF NOT EXISTS courier_status varchar(60),
  ADD COLUMN IF NOT EXISTS courier_meta jsonb,
  ADD COLUMN IF NOT EXISTS stock_deducted boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS cancel_reason varchar(255);
CREATE INDEX IF NOT EXISTS store_orders_courier_order_id_idx ON ecommerce.store_orders (courier_order_id);

ALTER TABLE ecommerce.store_settings
  ADD COLUMN IF NOT EXISTS same_day_config jsonb,
  ADD COLUMN IF NOT EXISTS borzo_api_token varchar(255),
  ADD COLUMN IF NOT EXISTS borzo_callback_secret varchar(255),
  ADD COLUMN IF NOT EXISTS borzo_sandbox boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS unpaid_auto_cancel_hours integer NOT NULL DEFAULT 24;

-- Backfill: orders that already had stock taken (paid online or COD prepaid).
-- Safe to re-run every deploy: cancelled orders are skipped (their stock was given back).
UPDATE ecommerce.store_orders
   SET stock_deducted = true
 WHERE stock_deducted = false
   AND status <> 'CANCELLED'
   AND (payment_status = 'PAID' OR (payment_method = 'COD' AND payment_status = 'PARTIAL'))
   AND NOT (payment_method = 'COD' AND payment_status = 'PAID' AND cod_prepaid_amount = 0);
