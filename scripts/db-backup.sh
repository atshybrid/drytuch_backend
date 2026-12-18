#!/usr/bin/env bash
# PostgreSQL backup — run BEFORE deploy, migrations, or any destructive local script.
#
# Local (from .env DATABASE_URL):
#   bash scripts/db-backup.sh
#
# Production server (/opt/gumasta, Docker gumasta-db):
#   bash scripts/db-backup.sh --docker-prod
#
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BACKUP_DIR="${BACKUP_DIR:-$ROOT/backups/postgres}"
STAMP="$(date +%Y%m%d-%H%M%S)"
MODE="${1:-local}"

mkdir -p "$BACKUP_DIR"

backup_file="$BACKUP_DIR/gumasta-${STAMP}.sql.gz"

validate_backup() {
  local min_bytes=1024
  local size
  size="$(wc -c < "$backup_file" | tr -d ' ')"
  if [[ "${size:-0}" -lt $min_bytes ]]; then
    rm -f "$backup_file"
    echo "ERROR: Backup failed or empty ($size bytes). Check pg_dump version vs Postgres server." >&2
    exit 1
  fi
}

# Homebrew often installs psql on PATH but pg_dump is an older major (version mismatch).
resolve_pg_dump() {
  local best=""
  local brew d
  for brew in /opt/homebrew /usr/local; do
    for d in "$brew"/opt/postgresql@*/bin/pg_dump; do
      [[ -x "$d" ]] || continue
      best="$d"
    done
  done
  if [[ -n "$best" ]]; then
    echo "$best"
    return 0
  fi
  if command -v pg_dump >/dev/null 2>&1; then
    command -v pg_dump
    return 0
  fi
  return 1
}

run_pg_dump() {
  local pg_dump_bin
  pg_dump_bin="$(resolve_pg_dump)" || return 1
  if ! "$pg_dump_bin" "$1" --no-owner --no-acl 2>&1 | gzip -9 > "$backup_file"; then
    echo "ERROR: pg_dump failed (often server vs client version mismatch). Try: brew install postgresql@16" >&2
    return 1
  fi
  validate_backup
  return 0
}

case "$MODE" in
  --docker-prod)
    cd "$ROOT"
    test -f docker-compose.prod.yml || { echo "Run from repo root on server" >&2; exit 1; }
    if ! docker compose -f docker-compose.prod.yml exec -T gumasta-db \
      pg_dump -U "${POSTGRES_USER:-postgres}" -d "${POSTGRES_DB:-gumasta}" --no-owner --no-acl \
      | gzip -9 > "$backup_file"; then
      echo "ERROR: docker pg_dump failed" >&2
      exit 1
    fi
    validate_backup
    ;;
  local | "")
    ENV_FILE="$ROOT/.env"
    if [[ -z "${DATABASE_URL:-}" && -f "$ENV_FILE" ]]; then
      set -a
      # shellcheck disable=SC1091
      source "$ENV_FILE"
      set +a
    fi
    if [[ -z "${DATABASE_URL:-}" ]]; then
      echo "ERROR: DATABASE_URL not set. Export it or create .env" >&2
      exit 1
    fi
    if ! run_pg_dump "$DATABASE_URL"; then
      echo "ERROR: Local backup failed. Install matching client: brew install postgresql@16" >&2
      echo "       Or restore from an existing dump: bash scripts/cofoods-prod-dump-restore-local.sh --from-dump backups/postgres/cofoods-prod-....sql.gz" >&2
      exit 1
    fi
    ;;
  *)
    echo "Usage: $0 [--docker-prod]" >&2
    exit 1
    ;;
esac

echo "✓ Backup: $backup_file ($(du -h "$backup_file" | awk '{print $1}'))"
# Keep last 14 backups in default dir (optional hygiene)
if [[ "$BACKUP_DIR" == "$ROOT/backups/postgres" ]]; then
  while IFS= read -r old; do rm -f "$old"; done < <(ls -1t "$BACKUP_DIR"/gumasta-*.sql.gz 2>/dev/null | tail -n +15)
fi
