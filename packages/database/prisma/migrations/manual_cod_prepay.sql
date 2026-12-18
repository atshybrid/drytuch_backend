-- COD online prepay: shipping fee or 5% when free delivery
ALTER TYPE ecommerce."StorePaymentStatus" ADD VALUE IF NOT EXISTS 'PARTIAL';

ALTER TABLE ecommerce.store_orders
  ADD COLUMN IF NOT EXISTS cod_prepay_required DECIMAL(12, 2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cod_prepaid_amount DECIMAL(12, 2) NOT NULL DEFAULT 0;
