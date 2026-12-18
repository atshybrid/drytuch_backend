-- Ecommerce: Razorpay or Cashfree checkout per store (idempotent)
ALTER TABLE ecommerce.store_settings
  ADD COLUMN IF NOT EXISTS payment_gateway VARCHAR(20) NOT NULL DEFAULT 'RAZORPAY',
  ADD COLUMN IF NOT EXISTS cashfree_client_id VARCHAR(100),
  ADD COLUMN IF NOT EXISTS cashfree_client_secret VARCHAR(255),
  ADD COLUMN IF NOT EXISTS cashfree_webhook_secret VARCHAR(255),
  ADD COLUMN IF NOT EXISTS cashfree_sandbox BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE ecommerce.store_orders
  ADD COLUMN IF NOT EXISTS cashfree_order_id VARCHAR(100),
  ADD COLUMN IF NOT EXISTS cashfree_payment_id VARCHAR(100);

CREATE INDEX IF NOT EXISTS store_orders_cashfree_order_id_idx
  ON ecommerce.store_orders (cashfree_order_id)
  WHERE cashfree_order_id IS NOT NULL;
