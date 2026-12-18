#!/usr/bin/env bash
# Forward Coolify production Postgres to Mac localhost:5439 (read-only dev use).
# Requires ~/.ssh/coolify and server at SSH_HOST (default 168.144.69.31).
#
#   bash scripts/coolify-db-tunnel.sh          # start tunnel
#   bash scripts/coolify-db-tunnel.sh stop     # stop tunnel + remote socat
#
# Then run API (do not commit prod password to .env):
#   export DATABASE_URL="$(bash scripts/coolify-db-tunnel.sh url)"
#   pnpm dev:api
#
set -euo pipefail

SSH_KEY="${SSH_KEY:-$HOME/.ssh/coolify}"
SSH_USER="${SSH_USER:-root}"
SSH_HOST="${SSH_HOST:-168.144.69.31}"
LOCAL_PORT="${LOCAL_PORT:-5439}"
REMOTE_BIND_PORT="${REMOTE_BIND_PORT:-5439}"
CONTAINER="${CONTAINER:-gumasta-dev-pg-tunnel}"
DB_NAME="${POSTGRES_DB:-gumasta}"
DB_USER="${POSTGRES_USER:-postgres}"

ssh_cmd() {
  ssh -i "$SSH_KEY" -o StrictHostKeyChecking=accept-new "$SSH_USER@$SSH_HOST" "$@"
}

stop_tunnel() {
  pkill -f "ssh.*${LOCAL_PORT}:127.0.0.1:${REMOTE_BIND_PORT}.*${SSH_HOST}" 2>/dev/null || true
  ssh_cmd "docker rm -f $CONTAINER" 2>/dev/null || true
  echo "Stopped Coolify DB tunnel."
}

if [[ "${1:-}" == "stop" ]]; then
  stop_tunnel
  exit 0
fi

if [[ "${1:-}" == "url" ]]; then
  PW="$(ssh_cmd 'set -a; source /opt/gumasta/.env; printf %s "$POSTGRES_PASSWORD"')"
  printf 'postgresql://%s:%s@127.0.0.1:%s/%s\n' "$DB_USER" "$PW" "$LOCAL_PORT" "$DB_NAME"
  exit 0
fi

if [[ "${1:-}" == "sync-env" ]]; then
  ROOT="$(cd "$(dirname "$0")/.." && pwd)"
  cd "$ROOT"
  bash "$0"
  bash "$0" url | python3 -c "
import re, pathlib, sys
url = sys.stdin.read().strip()
if not url.startswith('postgresql://'):
    sys.exit('Could not read DATABASE_URL from tunnel (is SSH to server up?)')
p = pathlib.Path('.env')
t = p.read_text()
if '# COOLFIFY_TUNNEL' not in t:
    if 'POSTGRES_PORT=5439' not in t:
        t = t.replace(
            'POSTGRES_PORT=5432\nDATABASE_URL=',
            '# COOLFIFY_TUNNEL: production via SSH tunnel (bash scripts/coolify-db-tunnel.sh)\nPOSTGRES_PORT=5439\nDATABASE_URL=',
            1,
        )
    else:
        t = '# COOLFIFY_TUNNEL: production via SSH tunnel (bash scripts/coolify-db-tunnel.sh)\n' + t
t = re.sub(r'^POSTGRES_PORT=.*', 'POSTGRES_PORT=5439', t, count=1)
t = re.sub(r'^DATABASE_URL=.*', 'DATABASE_URL=' + url, t, count=1)
p.write_text(t)
"
  echo "✓ .env DATABASE_URL → 127.0.0.1:${LOCAL_PORT} (Coolify production)"
  exit 0
fi

if lsof -iTCP:"$LOCAL_PORT" -sTCP:LISTEN >/dev/null 2>&1; then
  echo "Coolify DB tunnel already up on 127.0.0.1:${LOCAL_PORT}"
  exit 0
fi

stop_tunnel
ssh_cmd "docker run -d --name $CONTAINER --network gumasta_internal \
  -p 127.0.0.1:${REMOTE_BIND_PORT}:5432 alpine/socat \
  TCP-LISTEN:5432,fork,reuseaddr TCP:gumasta-db:5432"

ssh -i "$SSH_KEY" -f -N -o ExitOnForwardFailure=yes \
  -L "${LOCAL_PORT}:127.0.0.1:${REMOTE_BIND_PORT}" "$SSH_USER@$SSH_HOST"

if command -v pg_isready >/dev/null 2>&1; then
  PW="$(ssh_cmd 'set -a; source /opt/gumasta/.env; printf %s "$POSTGRES_PASSWORD"')"
  PGPASSWORD="$PW" pg_isready -h 127.0.0.1 -p "$LOCAL_PORT" -U "$DB_USER" -d "$DB_NAME" >/dev/null
fi

echo "Coolify DB → postgresql://${DB_USER}@127.0.0.1:${LOCAL_PORT}/${DB_NAME}"
echo "Export: DATABASE_URL=\"\$(bash scripts/coolify-db-tunnel.sh url)\""
echo "Stop:   bash scripts/coolify-db-tunnel.sh stop"
