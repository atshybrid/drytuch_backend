-- Mobile numbers: unique per tenant (same mobile allowed across different tenants / industries).
-- Run: psql "$DATABASE_URL" -f packages/database/prisma/migrations/manual_user_mobile_per_tenant.sql

ALTER TABLE identity.users DROP CONSTRAINT IF EXISTS users_mobile_key;

CREATE UNIQUE INDEX IF NOT EXISTS users_tenant_mobile_active_uidx
  ON identity.users (tenant_id, mobile)
  WHERE deleted_at IS NULL
    AND mobile IS NOT NULL
    AND tenant_id IS NOT NULL;
