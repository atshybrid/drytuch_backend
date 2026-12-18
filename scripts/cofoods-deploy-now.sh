#!/usr/bin/env bash
# One-shot deploy for cofoods.amoghnya.in (Coolify VPS at /opt/gumasta)
# Usage: bash scripts/cofoods-deploy-now.sh
set -euo pipefail

SSH_KEY="${SSH_KEY:-$HOME/.ssh/coolify}"
SSH_HOST="${SSH_HOST:-168.144.69.31}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

cd "$ROOT"
echo "→ Build packages + API..."
pnpm --filter @gumasta/types build
pnpm --filter @gumasta/common build
pnpm --filter @gumasta/database build
pnpm --filter @gumasta/api build
tar czf /tmp/gumasta-api-dist.tgz -C apps/api dist

echo "→ Wait for SSH..."
for i in $(seq 1 30); do
  ssh -i "$SSH_KEY" -o ConnectTimeout=15 -o ServerAliveInterval=30 root@"$SSH_HOST" 'echo ssh_ok' 2>/dev/null && break
  echo "  retry $i/30..."
  sleep 5
done

echo "→ Rsync (single session)..."
ssh -i "$SSH_KEY" -o ServerAliveInterval=30 root@"$SSH_HOST" "mkdir -p /opt/gumasta"
tar czf - \
  --exclude node_modules --exclude .git --exclude apps/mobile --exclude .env \
  --exclude .next --exclude dist --exclude .turbo \
  -C "$ROOT" . | \
  ssh -i "$SSH_KEY" -o ServerAliveInterval=30 root@"$SSH_HOST" 'tar xzf - -C /opt/gumasta'

scp -i "$SSH_KEY" /tmp/gumasta-api-dist.tgz root@"$SSH_HOST":/tmp/

echo "→ Deploy on server..."
ssh -i "$SSH_KEY" -o ServerAliveInterval=30 root@"$SSH_HOST" bash <<'REMOTE'
set -e
cd /opt/gumasta
for mig in \
  manual_retail_branch_optional_warehouse.sql \
  manual_bom_finished_variant.sql; do
  echo "→ migration $mig"
  cat "packages/database/prisma/migrations/$mig" | \
    docker compose -f docker-compose.prod.yml exec -T gumasta-db psql -U postgres -d gumasta 2>/dev/null || true
done
docker cp /tmp/gumasta-api-dist.tgz gumasta-api-1:/tmp/gumasta-api-dist.tgz
docker cp packages/database/prisma/schema.prisma gumasta-api-1:/app/prisma/schema.prisma
docker exec gumasta-api-1 bash -lc 'cd /app && rm -rf dist && tar xzf /tmp/gumasta-api-dist.tgz'
docker exec gumasta-api-1 bash -lc 'cd /app && npx --yes prisma@5.22.0 generate --schema=./prisma/schema.prisma'
docker compose -f docker-compose.prod.yml build web
docker compose -f docker-compose.prod.yml up -d web
docker compose -f docker-compose.prod.yml restart api
sleep 12
curl -sf https://cofoods.amoghnya.in/api/v1/health/live && echo " API OK"
REMOTE

echo ""
echo "✅ Done: https://cofoods.amoghnya.in/manufacturing/branches/new"
