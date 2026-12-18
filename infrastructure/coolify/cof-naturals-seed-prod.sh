#!/usr/bin/env bash
# Idempotent COF Naturals MANUFACTURING tenant (white-label app.cofnaturals.com). No wipe.
# Run on VPS after deploy: bash infrastructure/coolify/cof-naturals-seed-prod.sh
set -euo pipefail
cd /opt/gumasta

export MFG_WL_BUSINESS_NAME="${MFG_WL_BUSINESS_NAME:-COF}"
export MFG_WL_DOMAIN="${MFG_WL_DOMAIN:-app.cofnaturals.com}"
export MFG_WL_SLUG="${MFG_WL_SLUG:-cof-naturals}"
export MFG_WL_EMAIL="${MFG_WL_EMAIL:-owner@cofnaturals.com}"
export MFG_WL_MOBILE="${MFG_WL_MOBILE:-6305919042}"
export MFG_WL_MPIN="${MFG_WL_MPIN:-9042}"

echo "→ Ensure manufacture.settings.custom_domain column"
docker compose -f docker-compose.prod.yml exec -T gumasta-db \
  psql -U postgres -d gumasta -c \
  "ALTER TABLE manufacture.settings ADD COLUMN IF NOT EXISTS custom_domain VARCHAR(255);
   CREATE UNIQUE INDEX IF NOT EXISTS settings_custom_domain_key ON manufacture.settings (custom_domain) WHERE custom_domain IS NOT NULL;"

echo "→ Seed COF Naturals manufacturing tenant (owner ${MFG_WL_MOBILE} / MPIN ${MFG_WL_MPIN})"
set -a
eval "$(grep -E '^(POSTGRES_USER|POSTGRES_PASSWORD|POSTGRES_DB)=' .env | sed 's/\r$//' | sed 's/^/export /')"
set +a
DBURL="postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@gumasta-db:5432/${POSTGRES_DB:-gumasta}"

docker run --rm --network gumasta_internal \
  -v /opt/gumasta/packages/database:/work \
  -w /work \
  -e DATABASE_URL="$DBURL" \
  -e MFG_WL_BUSINESS_NAME \
  -e MFG_WL_DOMAIN \
  -e MFG_WL_SLUG \
  -e MFG_WL_EMAIL \
  -e MFG_WL_MOBILE \
  -e MFG_WL_MPIN \
  node:20-bookworm bash -lc '
    set -e
    apt-get update -qq && apt-get install -y -qq openssl ca-certificates python3 make g++ >/dev/null
    rm -rf node_modules
    npm install --silent @prisma/client@5.22.0 prisma@5.22.0 bcrypt@5.1.1 typescript@5.5.4 tsx@4.19.2
    npx prisma generate --schema=prisma/schema.prisma
    npx tsx prisma/seed-mfg-whitelabel-tenant.ts
  '

echo "→ Verify users with mobile ${MFG_WL_MOBILE} (separate row per tenant)"
docker compose -f docker-compose.prod.yml exec -T gumasta-db \
  psql -U postgres -d gumasta -c "
    SELECT u.mobile, u.email, t.business_name, i.code AS industry, ms.custom_domain
    FROM identity.users u
    JOIN identity.tenants t ON t.id = u.tenant_id
    JOIN identity.industries i ON i.id = t.industry_id
    LEFT JOIN manufacture.settings ms ON ms.tenant_id = t.id
    WHERE u.mobile = '${MFG_WL_MOBILE}' AND u.deleted_at IS NULL
    ORDER BY i.code;
  "

echo "→ Login scope (host → tenant)"
curl -sS -H "Host: ${MFG_WL_DOMAIN}" "http://127.0.0.1/api/v1/manufacturing/public/login-scope" | head -c 400
echo

echo "Done. Factory: https://${MFG_WL_DOMAIN}/manufacturing/login"
echo "Mobile ${MFG_WL_MOBILE} also on HexBee (ECOMMERCE) — manufacturing login uses this tenant only on ${MFG_WL_DOMAIN}."
