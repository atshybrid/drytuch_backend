-- AMR Agro Foods — go live on amragrofoods.com + admin 7997778977 / MPIN 8977
-- Run: psql "$DATABASE_URL" -f packages/database/prisma/migrations/manual_amr_agro_live.sql
-- Or production: pnpm db:seed-amr-agro-foods (preferred — full catalog + bcrypt hashes)

UPDATE ecommerce.store_settings
SET
  custom_domain = 'amragrofoods.com',
  store_slug = 'amragrofoods',
  is_live = true,
  support_phone = '7997778977',
  support_email = 'admin@amragrofoods.com'
WHERE store_slug = 'amragrofoods'
   OR tenant_id IN (
     SELECT id FROM identity.tenants
     WHERE business_name ILIKE '%AMR Agro%' AND deleted_at IS NULL
   );

-- After seed-amr-agro-foods, admin user is created with bcrypt MPIN.
-- Re-run: pnpm db:seed-amr-agro-foods on the server for password hashes.
