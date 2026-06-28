#!/usr/bin/env bash
# Deploy Gumasta to VPS (run from your Mac)
# Usage: ./infrastructure/coolify/deploy-remote.sh

set -euo pipefail

SSH_KEY="${SSH_KEY:-$HOME/.ssh/coolify}"
SSH_USER="${SSH_USER:-root}"
SSH_HOST="${SSH_HOST:-168.144.69.31}"
REMOTE_DIR="/opt/gumasta"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"

echo "→ Syncing project to ${SSH_USER}@${SSH_HOST}:${REMOTE_DIR}"
ssh -i "$SSH_KEY" "$SSH_USER@$SSH_HOST" "mkdir -p $REMOTE_DIR"

rsync -az --delete \
  --exclude node_modules \
  --exclude .git \
  --exclude apps/mobile \
  --exclude apps/ai-service/.venv \
  --exclude '**/__pycache__' \
  --exclude .env \
  -e "ssh -i $SSH_KEY" \
  "$ROOT/" "$SSH_USER@$SSH_HOST:$REMOTE_DIR/"

echo "→ Building and starting containers on server..."
ssh -i "$SSH_KEY" "$SSH_USER@$SSH_HOST" bash -s <<'REMOTE'
set -euo pipefail
cd /opt/gumasta

if [ ! -f .env ]; then
  echo "ERROR: /opt/gumasta/.env missing on server. Create it from .env.production.example first."
  exit 1
fi

# 2GB droplet: add swap if missing
if [ ! -f /swapfile ]; then
  fallocate -l 2G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=2048
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q swapfile /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

docker compose -f docker-compose.prod.yml up -d --build

echo "→ Waiting for API..."
for i in $(seq 1 30); do
  if curl -sf http://127.0.0.1:3000/api/v1/health/live >/dev/null 2>&1; then
    echo "API is up"
    break
  fi
  sleep 3
done

echo "→ DB push + seeds (first deploy)..."
docker compose -f docker-compose.prod.yml exec -T api sh -c 'cd /app && npx prisma db push --accept-data-loss' 2>/dev/null || true

REMOTE

echo "Done. Test:"
echo "  curl http://${SSH_HOST}:3000/api/v1/health"
echo "  curl http://${SSH_HOST}:3000/api/products"
