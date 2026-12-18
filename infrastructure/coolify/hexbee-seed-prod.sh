#!/usr/bin/env bash
# Idempotent HexBee tenant + admin on production DB (no wipe). Run on VPS: /opt/gumasta
set -euo pipefail
cd /opt/gumasta

echo "→ Seed HexBee (tenant, store, admin mobile/MPIN, catalog)"
set -a
eval "$(grep -E '^(POSTGRES_USER|POSTGRES_PASSWORD|POSTGRES_DB)=' .env | sed 's/\r$//' | sed 's/^/export /')"
set +a
DBURL="postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@gumasta-db:5432/${POSTGRES_DB:-gumasta}"

docker run --rm --network gumasta_internal \
  -v /opt/gumasta/packages/database:/work \
  -w /work \
  -e DATABASE_URL="$DBURL" \
  node:20-bookworm bash -lc '
    set -e
    apt-get update -qq && apt-get install -y -qq openssl ca-certificates python3 make g++ >/dev/null
    rm -rf node_modules
    npm install --silent @prisma/client@5.22.0 prisma@5.22.0 bcrypt@5.1.1 typescript@5.5.4 tsx@4.19.2
    npx prisma generate --schema=prisma/schema.prisma
    npx tsx prisma/seed-hexbee.ts
  '

echo "→ Verify admin user (mobile 6305919042, ECOMMERCE)"
docker compose -f docker-compose.prod.yml exec -T gumasta-db \
  psql -U postgres -d gumasta -c "
    SELECT u.mobile, u.email, t.business_name, i.code AS industry
    FROM identity.users u
    JOIN identity.tenants t ON t.id = u.tenant_id
    JOIN identity.industries i ON i.id = t.industry_id
    WHERE u.mobile = '6305919042' AND u.deleted_at IS NULL;
  "

echo "→ Smoke admin login via Traefik (same-origin /api)"
curl -sS -o /tmp/hb-login.json -w "login_http=%{http_code}\n" \
  -H "Host: hexbeefarms.com" \
  -H "Content-Type: application/json" \
  -d '{"mobile":"6305919042","mpin":"9042"}' \
  http://127.0.0.1/api/admin/auth/login || true
head -c 120 /tmp/hb-login.json 2>/dev/null; echo

echo "Done. Admin: https://hexbeefarms.com/admin/login"
