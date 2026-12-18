#!/usr/bin/env bash
# Deploy Gumasta platform to Coolify VPS (run from your Mac)
# Usage: ./infrastructure/coolify/deploy-remote.sh
# Avoids Mac /tmp heredocs (fails when system disk is full).

set -euo pipefail

SSH_KEY="${SSH_KEY:-$HOME/.ssh/coolify}"
SSH_USER="${SSH_USER:-root}"
SSH_HOST="${SSH_HOST:-168.144.69.31}"
REMOTE_DIR="/opt/gumasta"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"

PLATFORM_UI="${PLATFORM_UI:-gumasta.amoghnya.in}"
PLATFORM_API="${PLATFORM_API:-api.gumasta.amoghnya.in}"
TENANT_DOMAIN="${TENANT_DOMAIN:-drytuch.com}"
NISHCRAFTS_DOMAIN="${NISHCRAFTS_DOMAIN:-nishcrafts.in}"
AMRAGRO_DOMAIN="${AMRAGRO_DOMAIN:-amragrofoods.com}"
HEXBEE_DOMAIN="${HEXBEE_DOMAIN:-hexbeefarms.com}"
COF_NATURALS_DOMAIN="${COF_NATURALS_DOMAIN:-app.cofnaturals.com}"
SPA_DOMAIN="${SPA_DOMAIN:-spa.amoghnya.in}"
CAFE_DOMAIN="${CAFE_DOMAIN:-cafe.amoghnya.in}"
WORKSPACE_DOMAIN="${WORKSPACE_DOMAIN:-daxinspace.com}"

if [ -d /Volumes/Storage ]; then
  export TMPDIR="${TMPDIR:-/Volumes/Storage/tmp}"
  mkdir -p "$TMPDIR"
fi

echo "→ Freeing disk on server (Docker cache / old images)..."
ssh -i "$SSH_KEY" -o StrictHostKeyChecking=accept-new "$SSH_USER@$SSH_HOST" \
  'df -h / | tail -1; docker builder prune -af 2>/dev/null || true; docker image prune -af 2>/dev/null || true; df -h / | tail -1'

echo "→ Syncing project to ${SSH_USER}@${SSH_HOST}:${REMOTE_DIR}"
ssh -i "$SSH_KEY" -o StrictHostKeyChecking=accept-new "$SSH_USER@$SSH_HOST" "mkdir -p $REMOTE_DIR"

rsync -az --delete \
  --exclude node_modules \
  --exclude .git \
  --exclude apps/mobile \
  --exclude apps/ai-service/.venv \
  --exclude '**/__pycache__' \
  --exclude .env \
  --exclude '**/.next' \
  --exclude '**/dist' \
  -e "ssh -i $SSH_KEY" \
  "$ROOT/" "$SSH_USER@$SSH_HOST:$REMOTE_DIR/"

echo "→ Building and starting stack on server (Coolify Traefik)..."
BODY_SRC="$ROOT/infrastructure/coolify/deploy-remote-body.sh"
BODY_READY="$ROOT/infrastructure/coolify/.deploy-remote-body.ready.sh"

PLATFORM_UI="$PLATFORM_UI" PLATFORM_API="$PLATFORM_API" \
TENANT_DOMAIN="$TENANT_DOMAIN" NISHCRAFTS_DOMAIN="$NISHCRAFTS_DOMAIN" \
AMRAGRO_DOMAIN="$AMRAGRO_DOMAIN" HEXBEE_DOMAIN="$HEXBEE_DOMAIN" COF_NATURALS_DOMAIN="$COF_NATURALS_DOMAIN" SPA_DOMAIN="$SPA_DOMAIN" \
WORKSPACE_DOMAIN="$WORKSPACE_DOMAIN" \
python3 -c "
import os
from pathlib import Path
src = Path(r'''$BODY_SRC''')
dst = Path(r'''$BODY_READY''')
t = src.read_text()
for key in ('PLATFORM_UI','PLATFORM_API','TENANT_DOMAIN','NISHCRAFTS_DOMAIN','AMRAGRO_DOMAIN','HEXBEE_DOMAIN','COF_NATURALS_DOMAIN','SPA_DOMAIN','WORKSPACE_DOMAIN'):
    t = t.replace('__' + key + '__', os.environ[key])
dst.write_text(t)
print('remote body ready', dst.stat().st_size, 'bytes')
"

scp -i "$SSH_KEY" "$BODY_READY" "$SSH_USER@$SSH_HOST:/tmp/gumasta-deploy-remote.sh"
ssh -i "$SSH_KEY" "$SSH_USER@$SSH_HOST" "bash /tmp/gumasta-deploy-remote.sh"

echo ""
echo "✅ Deploy finished"
echo ""
echo "Domains (A → ${SSH_HOST}):"
echo "  ${PLATFORM_UI}  → Gumasta main UI / SuperAdmin"
echo "  ${PLATFORM_API} → Gumasta API"
echo "  ${TENANT_DOMAIN} → DryTuch shop"
echo "  ${NISHCRAFTS_DOMAIN} → Nish Crafts"
echo "  ${AMRAGRO_DOMAIN} → AMR Agro Foods"
echo "  ${HEXBEE_DOMAIN} → HexBee shop"
echo "  ${COF_NATURALS_DOMAIN} → COF Naturals manufacturing ERP"
echo "  ${SPA_DOMAIN} → GlowSpa"
echo "  ${CAFE_DOMAIN} → Cafe industry desk (default host)"
echo "  ${WORKSPACE_DOMAIN} → DaxinSpace workspace"
echo "  cofoods.amoghnya.in → Manufacturing ERP (Vedic Hivery / Co Foods)"
echo ""
echo "Mobile app: API host = ${PLATFORM_API} (tenant at login — not tenant custom domain)"
echo ""
echo "AMR Agro: https://${AMRAGRO_DOMAIN}"
echo "AMR Admin: https://${AMRAGRO_DOMAIN}/admin/login"
echo "HexBee: https://${HEXBEE_DOMAIN}"
echo "HexBee Admin: https://${HEXBEE_DOMAIN}/admin/login"
echo "COF Factory: https://${COF_NATURALS_DOMAIN}/manufacturing/login"
