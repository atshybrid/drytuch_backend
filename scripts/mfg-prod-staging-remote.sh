#!/usr/bin/env bash
# Deploy code + reset manufacturing data + apply local staging seed on cofoods.amoghnya.in
#
# Usage:
#   bash scripts/mfg-prod-staging-remote.sh
#   bash scripts/mfg-prod-staging-remote.sh --skip-rebuild   # seed only, no docker rebuild
set -euo pipefail

SSH_KEY="${SSH_KEY:-$HOME/.ssh/coolify}"
SSH_USER="${SSH_USER:-root}"
SSH_HOST="${SSH_HOST:-168.144.69.31}"
REMOTE_DIR="/opt/gumasta"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SKIP_REBUILD=false
[[ "${1:-}" == "--skip-rebuild" ]] && SKIP_REBUILD=true

if [ ! -f "$SSH_KEY" ]; then
  echo "ERROR: SSH key not found at $SSH_KEY" >&2
  exit 1
fi

if [ -d /Volumes/Storage ]; then
  export TMPDIR="${TMPDIR:-/Volumes/Storage/tmp}"
  mkdir -p "$TMPDIR"
fi

echo "═══════════════════════════════════════════════════════════"
echo " cofoods.amoghnya.in — deploy + staging reset + seed (DESTRUCTIVE — not normal deploy)"
echo " Server: ${SSH_USER}@${SSH_HOST}"
echo " $(date -Iseconds)"
echo "═══════════════════════════════════════════════════════════"

echo ""
echo "→ Build workspace packages..."
pnpm --filter @gumasta/types build
pnpm --filter @gumasta/common build
pnpm --filter @gumasta/database build

echo ""
echo "→ Rsync code to server..."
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
  --exclude '.turbo' \
  -e "ssh -i $SSH_KEY" \
  "$ROOT/" "$SSH_USER@$SSH_HOST:$REMOTE_DIR/"

rsync -az -e "ssh -i $SSH_KEY" \
  "$ROOT/packages/types/dist/" "$SSH_USER@$SSH_HOST:$REMOTE_DIR/packages/types/dist/"
rsync -az -e "ssh -i $SSH_KEY" \
  "$ROOT/packages/common/dist/" "$SSH_USER@$SSH_HOST:$REMOTE_DIR/packages/common/dist/"
rsync -az -e "ssh -i $SSH_KEY" \
  "$ROOT/packages/database/dist/" "$SSH_USER@$SSH_HOST:$REMOTE_DIR/packages/database/dist/"

if [[ "${CONFIRM_MFG_DATA_WIPE:-}" != "YES" ]]; then
  echo ""
  echo "REFUSED: This script wipes manufacturing data on production."
  echo "For code-only deploy use: ./infrastructure/coolify/deploy-remote.sh"
  echo ""
  echo "To run wipe+seed anyway:"
  echo "  CONFIRM_MFG_DATA_WIPE=YES bash scripts/mfg-prod-staging-remote.sh"
  exit 1
fi

echo ""
echo "→ Run staging reset + seed on production DB..."
ssh -i "$SSH_KEY" -o StrictHostKeyChecking=accept-new "$SSH_USER@$SSH_HOST" \
  "cd $REMOTE_DIR && CONFIRM_MFG_DATA_WIPE=YES bash scripts/mfg-prod-staging-seed.sh"

if [[ "$SKIP_REBUILD" != true ]]; then
  echo ""
  echo "→ Rebuild API + Web on server..."
  ssh -i "$SSH_KEY" -o StrictHostKeyChecking=accept-new "$SSH_USER@$SSH_HOST" \
    "cd $REMOTE_DIR && bash scripts/mfg-prod-deploy.sh --skip-migrate"
fi

echo ""
echo "→ Smoke check"
curl -sf -o /dev/null -w "health=%{http_code}\n" "https://cofoods.amoghnya.in/api/v1/health/live" || true

echo ""
echo "═══════════════════════════════════════════════════════════"
echo " Done: https://cofoods.amoghnya.in/manufacturing/login"
echo " Owner: 9876543210 / 3210"
echo " TS admin: 9876543221 / 3221 | KA admin: 9876543222 / 3222"
echo "═══════════════════════════════════════════════════════════"
