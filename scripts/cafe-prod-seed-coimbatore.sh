#!/usr/bin/env bash
# Run ON production server (/opt/gumasta) after cafe schema exists.
set -euo pipefail

cd "$(dirname "$0")/.."
COMPOSE="docker compose -f docker-compose.prod.yml"

set -a
# shellcheck disable=SC1091
eval "$(grep -E '^(POSTGRES_USER|POSTGRES_PASSWORD|POSTGRES_DB)=' .env | sed 's/\r$//' | sed 's/^/export /')"
set +a
DBURL="postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@gumasta-db:5432/${POSTGRES_DB:-gumasta}"

echo "→ Seeding Coimbatore Cafes (owner 7997991040, MPIN 1040, domain cafe.amoghnya.in)..."
docker run --rm --network gumasta_internal \
  -v "$(pwd)/packages/database:/work" \
  -w /work \
  -e DATABASE_URL="$DBURL" \
  -e TS_NODE_SKIP_PROJECT=1 \
  node:20-bookworm bash -lc '
    set -e
    apt-get update -qq && apt-get install -y -qq openssl ca-certificates python3 make g++ >/dev/null
    rm -rf node_modules
    npm install --silent @prisma/client@5.22.0 prisma@5.22.0 bcrypt@5.1.1 typescript@5.5.4 ts-node@10.9.2
    npx prisma generate --schema=prisma/schema.prisma
    npx ts-node --compiler-options "{\"module\":\"CommonJS\",\"esModuleInterop\":true,\"target\":\"ES2020\",\"moduleResolution\":\"node\",\"strict\":true}" prisma/seed-cafe-coimbatore-tenant.ts
  '
echo "✅ Coimbatore Cafes seed done"
