#!/usr/bin/env bash
# Safe manufacturing + branch web deploy (from Mac → production server).
# - Rsyncs code to /opt/gumasta (no .env overwrite)
# - Runs manufacturing SQL migrations only (idempotent)
# - Rebuilds api + web — NO full DB seed
#
# Usage:
#   bash scripts/mfg-prod-deploy-remote.sh
#   bash scripts/mfg-prod-deploy-remote.sh --skip-migrate
set -euo pipefail

SSH_KEY="${SSH_KEY:-$HOME/.ssh/coolify}"
SSH_USER="${SSH_USER:-root}"
SSH_HOST="${SSH_HOST:-168.144.69.31}"
REMOTE_DIR="/opt/gumasta"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
SKIP_MIGRATE=false
[[ "${1:-}" == "--skip-migrate" ]] && SKIP_MIGRATE=true

if [ ! -f "$SSH_KEY" ]; then
  echo "ERROR: SSH key not found at $SSH_KEY" >&2
  exit 1
fi

if [ -d /Volumes/Storage ]; then
  export TMPDIR="${TMPDIR:-/Volumes/Storage/tmp}"
  mkdir -p "$TMPDIR"
fi

echo "═══════════════════════════════════════════════════════════"
echo " Manufacturing + branch web — safe remote deploy"
echo " Server: ${SSH_USER}@${SSH_HOST}:${REMOTE_DIR}"
echo " $(date -Iseconds)"
echo "═══════════════════════════════════════════════════════════"

echo ""
echo "→ Disk check on server..."
ssh -i "$SSH_KEY" -o StrictHostKeyChecking=accept-new "$SSH_USER@$SSH_HOST" \
  'df -h / | tail -1; docker builder prune -af 2>/dev/null || true'

echo ""
echo "→ Building workspace packages (types, common, database) for Docker dist..."
pnpm --filter @gumasta/types build
pnpm --filter @gumasta/common build
pnpm --filter @gumasta/database build

echo ""
echo "→ Syncing code (api, web, packages — excludes mobile & .env)..."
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

echo ""
echo "→ Syncing workspace package dist (required for API Docker build)..."
rsync -az -e "ssh -i $SSH_KEY" \
  "$ROOT/packages/types/dist/" "$SSH_USER@$SSH_HOST:$REMOTE_DIR/packages/types/dist/"
rsync -az -e "ssh -i $SSH_KEY" \
  "$ROOT/packages/common/dist/" "$SSH_USER@$SSH_HOST:$REMOTE_DIR/packages/common/dist/"
rsync -az -e "ssh -i $SSH_KEY" \
  "$ROOT/packages/database/dist/" "$SSH_USER@$SSH_HOST:$REMOTE_DIR/packages/database/dist/"

echo ""
echo "→ Running safe manufacturing deploy on server..."
REMOTE_CMD="cd $REMOTE_DIR && bash scripts/mfg-prod-deploy.sh"
if [[ "$SKIP_MIGRATE" == true ]]; then
  REMOTE_CMD="cd $REMOTE_DIR && bash scripts/mfg-prod-deploy.sh --skip-migrate"
fi
ssh -i "$SSH_KEY" -o StrictHostKeyChecking=accept-new "$SSH_USER@$SSH_HOST" "$REMOTE_CMD"

echo ""
echo "✅ Manufacturing deploy complete"
echo ""
echo "Smoke test:"
echo "  https://cofoods.amoghnya.in/manufacturing"
echo "  https://cofoods.amoghnya.in/manufacturing/branches"
echo "  https://cofoods.amoghnya.in/branch-manager"
echo ""
echo "API health:"
curl -sf "https://cofoods.amoghnya.in/api/v1/health/live" && echo " live ✓" || echo " (check manually)"
