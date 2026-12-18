#!/usr/bin/env bash
# Local dev: one PostgreSQL *database* per industry (same API codebase, switch DATABASE_URL).
# Manufacturing wipes/seeds never touch cafe data when each industry uses its own DB name.
#
#   bash scripts/local-industry-db.sh status
#   bash scripts/local-industry-db.sh switch mfg|manufacturing|cafe
#   bash scripts/local-industry-db.sh create mfg|manufacturing|cafe
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ENV_FILE="$ROOT/.env"
MARKER="$ROOT/.local-db-industry"

DB_MFG="gumasta_mfg"
DB_CAFE="gumasta_cafe"

load_env() {
  if [[ -f "$ENV_FILE" ]]; then
    set -a
    # shellcheck disable=SC1091
    source "$ENV_FILE"
    set +a
  fi
}

db_name_from_url() {
  python3 - "$1" <<'PY'
import sys
from urllib.parse import urlparse
u = urlparse(sys.argv[1])
print((u.path or "/").lstrip("/").split("?")[0] or "")
PY
}

url_with_db() {
  local new_db="$1"
  python3 - "$DATABASE_URL" "$new_db" <<'PY'
import sys
from urllib.parse import urlparse, urlunparse
base, db = sys.argv[1], sys.argv[2]
u = urlparse(base)
print(urlunparse(u._replace(path=f"/{db}")))
PY
}

set_database_url_in_env() {
  local new_url="$1"
  local industry="$2"
  if [[ ! -f "$ENV_FILE" ]]; then
    echo "Missing $ENV_FILE — copy from .env.example first" >&2
    exit 1
  fi
  cp "$ENV_FILE" "$ENV_FILE.bak.$(date +%Y%m%d%H%M%S)"
  python3 - "$ENV_FILE" "$new_url" <<'PY'
import pathlib, sys
path = pathlib.Path(sys.argv[1])
url = sys.argv[2]
lines = path.read_text().splitlines()
out = []
found = False
for line in lines:
    if line.startswith("DATABASE_URL="):
        out.append(f"DATABASE_URL={url}")
        found = True
    else:
        out.append(line)
if not found:
    out.append(f"DATABASE_URL={url}")
path.write_text("\n".join(out) + "\n")
PY
  echo "$industry" > "$MARKER"
}

ensure_base_url() {
  load_env
  if [[ -z "${DATABASE_URL:-}" ]]; then
    local user
    user="$(whoami)"
    DATABASE_URL="postgresql://${user}@localhost:5432/gumasta"
    echo "DATABASE_URL not set — using $DATABASE_URL"
  fi
}

create_db_if_missing() {
  local db="$1"
  local url
  url="$(url_with_db "$db")"
  if ! psql "$url" -t -A -c "SELECT 1" >/dev/null 2>&1; then
    echo "Creating database: $db"
    createdb "$db"
  fi
  DATABASE_URL="$url"
}

schema_bootstrap() {
  psql "$DATABASE_URL" -f "$ROOT/infrastructure/docker/init-schemas.sql" >/dev/null
  (cd "$ROOT" && pnpm db:generate && DATABASE_URL="$DATABASE_URL" pnpm db:push)
}

cmd_status() {
  load_env
  echo "══════════════════════════════════════════════"
  echo " Local industry databases"
  echo "══════════════════════════════════════════════"
  if [[ -f "$MARKER" ]]; then
    echo "Active industry (marker): $(cat "$MARKER")"
  else
    echo "Active industry (marker): (not set — infer from DATABASE_URL)"
  fi
  if [[ -n "${DATABASE_URL:-}" ]]; then
    echo "DATABASE_URL db name: $(db_name_from_url "$DATABASE_URL")"
  else
    echo "DATABASE_URL: (missing in .env)"
  fi
  echo ""
  local user db url
  user="$(python3 - "${DATABASE_URL:-postgresql://$(whoami)@localhost:5432/gumasta}" <<'PY'
import sys
from urllib.parse import urlparse
u = urlparse(sys.argv[1])
print(u.username or "")
PY
)"
  for db in "$DB_MFG" "$DB_CAFE" gumasta; do
    url="$(url_with_db "$db" 2>/dev/null || echo "")"
    if [[ -n "$url" ]] && psql "$url" -t -A -c "SELECT 1" >/dev/null 2>&1; then
      echo "  ✓ $db exists"
    else
      echo "  ○ $db (not created)"
    fi
  done
  echo ""
  echo "Switch:  bash scripts/local-industry-db.sh switch mfg|café"
  echo "Create:  bash scripts/local-industry-db.sh create mfg|cafe"
}

cmd_switch() {
  local which="${1:-}"
  ensure_base_url
  local db industry
  case "$which" in
    mfg|manufacturing|manufacture)
      db="$DB_MFG"
      industry="manufacturing"
      ;;
    cafe|café)
      db="$DB_CAFE"
      industry="cafe"
      ;;
    *)
      echo "Usage: $0 switch mfg|manufacturing|cafe" >&2
      exit 1
      ;;
  esac
  local url
  url="$(url_with_db "$db")"
  if ! psql "$url" -t -A -c "SELECT 1" >/dev/null 2>&1; then
    echo "Database $db does not exist. Run: $0 create $which" >&2
    exit 1
  fi
  set_database_url_in_env "$url" "$industry"
  echo "✓ Switched .env to $db ($industry)"
  echo "  Restart API + Web (pnpm dev:api, web dev) so Prisma picks up the URL."
}

cmd_create() {
  local which="${1:-}"
  ensure_base_url
  case "$which" in
    mfg|manufacturing|manufacture)
      create_db_if_missing "$DB_MFG"
      set_database_url_in_env "$DATABASE_URL" "manufacturing"
      echo "→ Prisma schema push..."
      schema_bootstrap
      echo "→ Manufacturing SQL migrations..."
      (cd "$ROOT" && bash scripts/mfg-prod-migrate.sh --apply)
      psql "$DATABASE_URL" -f "$ROOT/infrastructure/local/mfg-packaging-uoms.sql" -q
      if ! psql "$DATABASE_URL" -t -A -c "SELECT 1 FROM manufacture.settings LIMIT 1" 2>/dev/null | grep -q 1; then
        (cd "$ROOT" && pnpm --filter @gumasta/database db:seed-mfg-local-bootstrap)
      fi
      (cd "$ROOT" && make mfg-staging)
      echo ""
      echo "✓ $DB_MFG ready — owner 9876543210 / 3210"
      ;;
    cafe)
      create_db_if_missing "$DB_CAFE"
      set_database_url_in_env "$DATABASE_URL" "cafe"
      echo "→ Prisma schema push..."
      schema_bootstrap
      echo "→ Cafe SQL migrations..."
      (cd "$ROOT" && bash scripts/cafe-prod-migrate.sh --apply)
      (cd "$ROOT" && pnpm --filter @gumasta/database db:seed-cafe-demo)
      echo ""
      echo "✓ $DB_CAFE ready — see seed output for cafe demo mobiles"
      ;;
    *)
      echo "Usage: $0 create mfg|manufacturing|cafe" >&2
      exit 1
      ;;
  esac
  echo "  DATABASE_URL=$(grep '^DATABASE_URL=' "$ENV_FILE" | cut -d= -f2-)"
}

main() {
  local cmd="${1:-status}"
  shift || true
  case "$cmd" in
    status) cmd_status ;;
    switch) cmd_switch "${1:-}" ;;
    create) cmd_create "${1:-}" ;;
    *)
      echo "Usage: $0 {status|switch|create} ..." >&2
      exit 1
      ;;
  esac
}

main "$@"
