#!/usr/bin/env bash
# Run ON the Droplet at /opt/gumasta after rsync
set -euo pipefail
cd /opt/gumasta

echo "→ Building API image..."
docker compose -f docker-compose.prod.yml build api --no-cache

echo "→ Starting stack..."
docker compose -f docker-compose.prod.yml up -d

echo "→ Waiting for Postgres..."
sleep 8

echo "→ DB schema push..."
docker compose -f docker-compose.prod.yml --profile init run --rm db-push

echo "→ Seeds (first deploy)..."
docker run --rm --network gumasta_default \
  -v /opt/gumasta:/app -w /app \
  --env-file /opt/gumasta/.env \
  -e DATABASE_URL="postgresql://${POSTGRES_USER:-postgres}:${POSTGRES_PASSWORD}@postgres:5432/${POSTGRES_DB:-gumasta}" \
  node:20-bookworm-slim bash -c '
    apt-get update -qq && apt-get install -y -qq openssl ca-certificates python3 make g++ >/dev/null
    corepack enable && corepack prepare pnpm@9.12.0 --activate
    pnpm install --frozen-lockfile
    pnpm --filter @gumasta/database exec prisma generate --schema=prisma/schema.prisma
    pnpm db:seed
    pnpm db:seed-drytuch
    pnpm db:seed-drytuch-store
    pnpm db:seed-drytuch-dried-foods
  '

echo "→ Health checks..."
sleep 5
curl -sf http://127.0.0.1:3000/api/v1/health/live && echo " API live"
curl -sf http://127.0.0.1:3000/api/products | head -c 120 && echo "..."

docker compose -f docker-compose.prod.yml ps
