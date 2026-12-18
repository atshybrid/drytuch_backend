#!/usr/bin/env bash
# Run ON production server (/opt/gumasta).
# Clears manufacturing transactional data (keeps role logins) + seeds 3-unit staging org.
#
#   bash scripts/mfg-prod-staging-seed.sh
set -euo pipefail

cd "$(dirname "$0")/.."
COMPOSE="docker compose -f docker-compose.prod.yml"

if [[ "${CONFIRM_MFG_DATA_WIPE:-}" != "YES" ]]; then
  echo "REFUSED: This script DELETES manufacturing operational data on the target DB."
  echo "It is NOT part of normal deploy (deploy-remote.sh never runs this)."
  echo ""
  echo "Take a backup first:"
  echo "  bash scripts/db-backup.sh --docker-prod"
  echo ""
  echo "Then run:"
  echo "  CONFIRM_MFG_DATA_WIPE=YES bash scripts/mfg-prod-staging-seed.sh"
  exit 1
fi

echo "→ Safety backup before wipe..."
bash scripts/db-backup.sh --docker-prod

echo "═══════════════════════════════════════════════════════════"
echo " Cofoods manufacturing — STAGING RESET + SEED"
echo " $(date -Iseconds)"
echo " WARNING: Deletes products, partners, sales, stock, org structure"
echo " KEEPS: user logins (MPIN), roles, tenant, settings shell"
echo "═══════════════════════════════════════════════════════════"

echo ""
echo "→ Step 1: Reset operational data"
cat infrastructure/local/mfg-staging-reset.sql | \
  $COMPOSE exec -T gumasta-db psql -U postgres -d gumasta -v ON_ERROR_STOP=1

echo ""
echo "→ Step 2: Apply unit-financial-scope migration (idempotent)"
if [[ -f packages/database/prisma/migrations/manual_unit_financial_scope.sql ]]; then
  cat packages/database/prisma/migrations/manual_unit_financial_scope.sql | \
    $COMPOSE exec -T gumasta-db psql -U postgres -d gumasta -v ON_ERROR_STOP=1 || true
fi

echo ""
echo "→ Step 3: Seed 3-unit org + role logins"
set -a
# shellcheck disable=SC1091
eval "$(grep -E '^(POSTGRES_USER|POSTGRES_PASSWORD|POSTGRES_DB)=' .env | sed 's/\r$//' | sed 's/^/export /')"
set +a
DBURL="postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@gumasta-db:5432/${POSTGRES_DB:-gumasta}"

docker run --rm --network gumasta_internal \
  -v /opt/gumasta/packages/database:/work \
  -w /work \
  -e DATABASE_URL="$DBURL" \
  -e TS_NODE_SKIP_PROJECT=1 \
  node:20-bookworm bash -lc '
    set -e
    apt-get update -qq && apt-get install -y -qq openssl ca-certificates python3 make g++ >/dev/null
    rm -rf node_modules
    npm install --silent @prisma/client@5.22.0 prisma@5.22.0 bcrypt@5.1.1 typescript@5.5.4 ts-node@10.9.2
    npx prisma generate --schema=prisma/schema.prisma
    npx ts-node --compiler-options "{\"module\":\"CommonJS\",\"esModuleInterop\":true,\"target\":\"ES2020\",\"moduleResolution\":\"node\",\"strict\":true}" prisma/seed-mfg-staging.ts
  '

echo ""
echo "→ Step 4: Verify org structure"
$COMPOSE exec -T gumasta-db psql -U postgres -d gumasta -c \
  "SELECT legal_name, gstin FROM identity.legal_entities WHERE legal_name LIKE 'STAGING%' ORDER BY is_primary DESC;"
$COMPOSE exec -T gumasta-db psql -U postgres -d gumasta -c \
  "SELECT b.code, b.name FROM identity.branches b JOIN identity.tenants t ON t.id = b.tenant_id JOIN master.industries i ON i.id = t.industry_id WHERE i.code = 'MANUFACTURING' ORDER BY b.code;"
$COMPOSE exec -T gumasta-db psql -U postgres -d gumasta -c \
  "SELECT mobile, email FROM identity.users u JOIN identity.tenants t ON t.id = u.tenant_id JOIN master.industries i ON i.id = t.industry_id WHERE i.code = 'MANUFACTURING' AND u.mobile IS NOT NULL AND u.deleted_at IS NULL ORDER BY mobile LIMIT 15;"

echo ""
echo "✅ Staging seed complete on production DB"
