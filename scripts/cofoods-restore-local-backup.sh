#!/usr/bin/env bash
# Restore a cofoods-prod-*.sql.gz into LOCAL DATABASE_URL (no SSH).
#   bash scripts/cofoods-restore-local-backup.sh backups/postgres/cofoods-prod-20261023-121156.sql.gz
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DUMP_FILE="${1:-}"

if [[ -z "$DUMP_FILE" || ! -f "$DUMP_FILE" ]]; then
  echo "Usage: $0 backups/postgres/cofoods-prod-<stamp>.sql.gz" >&2
  exit 1
fi

cd "$ROOT"
if [[ -f .env ]]; then
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
fi

[[ -n "${DATABASE_URL:-}" ]] || { echo "DATABASE_URL missing in .env" >&2; exit 1; }

echo "→ Local backup before restore…"
bash "$ROOT/scripts/db-backup.sh"

DB_NAME="$(python3 -c "import os,urllib.parse; u=urllib.parse.urlparse(os.environ['DATABASE_URL']); print((u.path or '/gumasta').lstrip('/'))")"
ADMIN_URL="$(python3 -c "import os,urllib.parse; u=urllib.parse.urlparse(os.environ['DATABASE_URL']); print(urllib.parse.urlunparse((u.scheme,u.netloc,'/postgres','','','')))")"

psql "$ADMIN_URL" -v ON_ERROR_STOP=1 -c \
  "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$DB_NAME' AND pid <> pg_backend_pid();"
psql "$ADMIN_URL" -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS \"$DB_NAME\";"
psql "$ADMIN_URL" -v ON_ERROR_STOP=1 -c "CREATE DATABASE \"$DB_NAME\";"

echo "→ Importing $DUMP_FILE …"
gunzip -c "$DUMP_FILE" | sed -E \
  -e '/^SET transaction_timeout/d' \
  -e '/^SET idle_in_transaction_session_timeout/d' \
  | python3 "$ROOT/scripts/cofoods-restore-filter.py" \
  | psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -q

echo "✅ Restored. Restart pnpm dev:api and re-login (prod MPINs, not staging seed)."
