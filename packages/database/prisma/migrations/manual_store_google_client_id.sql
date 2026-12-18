-- Shopper Gmail login: OAuth Web Client ID per store (Admin → Settings)
ALTER TABLE ecommerce.store_settings
  ADD COLUMN IF NOT EXISTS google_client_id VARCHAR(255) NULL;
