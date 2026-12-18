#!/usr/bin/env bash
# Sync wipe SQL to server and run Cofoods tenant wipe (admin logins only).
#
#   CONFIRM_MFG_DATA_WIPE=YES bash scripts/cofoods-prod-wipe-keep-admin-remote.sh
set -euo pipefail

SSH_KEY="${SSH_KEY:-$HOME/.ssh/coolify}"
SSH_USER="${SSH_USER:-root}"
SSH_HOST="${SSH_HOST:-168.144.69.31}"
REMOTE_DIR="/opt/gumasta"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"

if [[ "${CONFIRM_MFG_DATA_WIPE:-}" != "YES" ]]; then
  echo "REFUSED: Destructive Cofoods tenant wipe on production."
  echo "  CONFIRM_MFG_DATA_WIPE=YES bash scripts/cofoods-prod-wipe-keep-admin-remote.sh"
  exit 1
fi

if [ ! -f "$SSH_KEY" ]; then
  echo "ERROR: SSH key not found at $SSH_KEY" >&2
  exit 1
fi

echo "→ Sync wipe scripts to ${SSH_HOST}..."
ssh -i "$SSH_KEY" -o StrictHostKeyChecking=accept-new "$SSH_USER@$SSH_HOST" "mkdir -p $REMOTE_DIR/infrastructure/coolify $REMOTE_DIR/scripts"
rsync -az -e "ssh -i $SSH_KEY" \
  "$ROOT/infrastructure/coolify/cofoods-manufacturing-reset-data.sql" \
  "$ROOT/infrastructure/coolify/cofoods-manufacturing-ensure-admin.sql" \
  "$ROOT/infrastructure/coolify/cofoods-manufacturing-prune-users-keep-admin.sql" \
  "$SSH_USER@$SSH_HOST:$REMOTE_DIR/infrastructure/coolify/"
rsync -az -e "ssh -i $SSH_KEY" \
  "$ROOT/scripts/cofoods-prod-wipe-keep-admin.sh" \
  "$SSH_USER@$SSH_HOST:$REMOTE_DIR/scripts/"

echo "→ Run wipe on server..."
ADMIN_MOBILE="${COFOODS_ADMIN_MOBILE:-6305919042}"
ADMIN_MPIN="${COFOODS_ADMIN_MPIN:-${ADMIN_MOBILE: -4}}"
ADMIN_HASH="${COFOODS_ADMIN_MPIN_HASH:-\$2b\$12\$xJVy0gGP3.c30DVKMkt2EexYG44iOa925QsBWL4fcm.xbGLLvUjIS}"
ssh -i "$SSH_KEY" -o StrictHostKeyChecking=accept-new "$SSH_USER@$SSH_HOST" \
  "cd $REMOTE_DIR && CONFIRM_MFG_DATA_WIPE=YES \
  COFOODS_ADMIN_MOBILE='${ADMIN_MOBILE}' \
  COFOODS_ADMIN_MPIN='${ADMIN_MPIN}' \
  COFOODS_ADMIN_MPIN_HASH='${ADMIN_HASH}' \
  bash scripts/cofoods-prod-wipe-keep-admin.sh"

echo "Done. https://cofoods.amoghnya.in/manufacturing/login"
echo "Admin: ${ADMIN_MOBILE} / MPIN ${ADMIN_MPIN}"
