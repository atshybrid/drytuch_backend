#!/usr/bin/env bash
# Download Coolify production Postgres (cofoods / gumasta) and restore into LOCAL DATABASE_URL.
# Production: read-only pg_dump on server — no DELETE/wipe on prod.
#
#   bash scripts/cofoods-prod-dump-restore-local.sh
#   bash scripts/cofoods-prod-dump-restore-local.sh --from-dump backups/postgres/cofoods-prod-20261028-122818.sql.gz
#
# Requires: ~/.ssh/coolify, pg_dump/pg_restore or psql, gzip
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
FROM_DUMP=""
if [[ "${1:-}" == "--from-dump" && -n "${2:-}" ]]; then
  FROM_DUMP="$2"
  shift 2
fi
SSH_KEY="${SSH_KEY:-$HOME/.ssh/coolify}"
SSH_USER="${SSH_USER:-root}"
SSH_HOST="${SSH_HOST:-168.144.69.31}"
REMOTE_DIR="${REMOTE_DIR:-/opt/gumasta}"
BACKUP_DIR="${BACKUP_DIR:-$ROOT/backups/postgres}"
STAMP="$(date +%Y%m%d-%H%M%S)"
DUMP_FILE="$BACKUP_DIR/cofoods-prod-${STAMP}.sql.gz"

cd "$ROOT"
mkdir -p "$BACKUP_DIR"

if [[ -f "$ROOT/.env" ]]; then
  set -a
  # shellcheck disable=SC1091
  source "$ROOT/.env"
  set +a
fi

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "ERROR: DATABASE_URL not set in .env" >&2
  exit 1
fi

if [[ -n "$FROM_DUMP" ]]; then
  DUMP_FILE="$ROOT/$FROM_DUMP"
  if [[ ! -f "$DUMP_FILE" ]]; then
    DUMP_FILE="$FROM_DUMP"
  fi
  if [[ ! -f "$DUMP_FILE" ]]; then
    echo "ERROR: Dump not found: $FROM_DUMP" >&2
    exit 1
  fi
  echo "→ Using existing dump (skipping backup + SSH): $DUMP_FILE"
else
  echo "→ Local safety backup (current DATABASE_URL)…"
  if ! bash "$ROOT/scripts/db-backup.sh"; then
    echo "WARN: Pre-restore backup failed (pg_dump version?). Continue only if you have another backup." >&2
    read -r -p "Continue restore without backup? [y/N] " ans
    [[ "${ans:-}" == [yY] ]] || exit 1
  fi

  echo "→ Remote pg_dump on $SSH_HOST (Docker gumasta-db)…"
  ssh -i "$SSH_KEY" -o StrictHostKeyChecking=accept-new "$SSH_USER@$SSH_HOST" \
    "cd '$REMOTE_DIR' && docker compose -f docker-compose.prod.yml exec -T gumasta-db \
      pg_dump -U \"\${POSTGRES_USER:-postgres}\" -d \"\${POSTGRES_DB:-gumasta}\" --no-owner --no-acl" \
    | gzip -9 > "$DUMP_FILE"

  SIZE="$(wc -c < "$DUMP_FILE" | tr -d ' ')"
  if [[ "${SIZE:-0}" -lt 400000 ]]; then
    echo "ERROR: Prod dump too small (${SIZE} bytes). Check SSH and docker on server." >&2
    exit 1
  fi
  echo "✓ Prod dump: $DUMP_FILE ($(du -h "$DUMP_FILE" | awk '{print $1}'))"
fi

# Parse db name from DATABASE_URL for terminate/drop
DB_NAME="$(python3 - <<'PY'
import os, urllib.parse
u = urllib.parse.urlparse(os.environ["DATABASE_URL"])
print((u.path or "/gumasta").lstrip("/") or "gumasta")
PY
)"

ADMIN_URL="$(python3 - <<'PY'
import os, urllib.parse
u = urllib.parse.urlparse(os.environ["DATABASE_URL"])
# connect to postgres maintenance db
path = "/postgres"
print(urllib.parse.urlunparse((u.scheme, u.netloc, path, "", "", "")))
PY
)"

echo "→ Restore into local database: $DB_NAME"
echo "   (replaces all data in this DB — your pre-restore backup is in $BACKUP_DIR)"

if ! command -v psql >/dev/null 2>&1; then
  echo "ERROR: psql not found. Install PostgreSQL client." >&2
  exit 1
fi

psql "$ADMIN_URL" -v ON_ERROR_STOP=1 <<SQL
SELECT pg_terminate_backend(pid)
FROM pg_stat_activity
WHERE datname = '$DB_NAME' AND pid <> pg_backend_pid();
SQL

psql "$ADMIN_URL" -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS \"$DB_NAME\";"
psql "$ADMIN_URL" -v ON_ERROR_STOP=1 -c "CREATE DATABASE \"$DB_NAME\";"

# Full pg_dump already includes CREATE SCHEMA — do not run init-schemas.sql first.

echo "→ Importing dump (may take several minutes)…"
# Prod is Postgres 17; strip PG17-only GUCs when restoring to older local (e.g. Homebrew 14).
# Plain pg_dump COPY order is not FK-safe; disable constraint triggers during data load.
gunzip -c "$DUMP_FILE" | sed -E \
  -e '/^SET transaction_timeout/d' \
  -e '/^SET idle_in_transaction_session_timeout/d' \
  | python3 "$ROOT/scripts/cofoods-restore-filter.py" \
  | psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q

echo ""
echo "✅ Local DB now mirrors cofoods production snapshot."
echo "   DATABASE_URL host: $(python3 -c "import os,urllib.parse; u=urllib.parse.urlparse(os.environ['DATABASE_URL']); print(u.hostname, u.port or 5432, sep=':')")"
echo "   Restart: pnpm dev:api && pnpm dev:web — then re-login (JWT stale)."
echo "   Prod dump kept: $DUMP_FILE"
