#!/usr/bin/env bash
# Pull Coolify production Postgres (includes live Nish Crafts catalog) into LOCAL DATABASE_URL.
# Read-only pg_dump on server — no production wipe.
#
#   bash scripts/nishcrafts-prod-dump-restore-local.sh
#   bash scripts/nishcrafts-prod-dump-restore-local.sh --from-dump backups/postgres/nishcrafts-prod-20261101-120000.sql.gz
#
# Requires: ~/.ssh/coolify, local PostgreSQL matching restore filter (see cofoods-restore-filter.py)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
FROM_DUMP=""
if [[ "${1:-}" == "--from-dump" && -n "${2:-}" ]]; then
  FROM_DUMP="$2"
fi

STAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP_DIR="${BACKUP_DIR:-$ROOT/backups/postgres}"
mkdir -p "$BACKUP_DIR"

if [[ -n "$FROM_DUMP" ]]; then
  exec bash "$ROOT/scripts/cofoods-prod-dump-restore-local.sh" --from-dump "$FROM_DUMP"
fi

echo "→ Nish Crafts / ecommerce: mirroring production DB into local DATABASE_URL"
echo "   (Full DB restore — manufacturing/cafe on this Mac DB will be replaced.)"
echo ""

bash "$ROOT/scripts/cofoods-prod-dump-restore-local.sh"

# Rename latest cofoods-prod dump for clarity (optional copy)
LATEST="$(ls -1t "$BACKUP_DIR"/cofoods-prod-*.sql.gz 2>/dev/null | head -1)"
if [[ -n "$LATEST" ]]; then
  LINK="$BACKUP_DIR/nishcrafts-prod-${STAMP}.sql.gz"
  cp -f "$LATEST" "$LINK"
  echo "✓ Also saved as: $LINK"
fi

echo ""
echo "Next:"
echo "  1. pnpm dev:api   (uses .env DATABASE_URL)"
echo "  2. apps/mobile/.env → EXPO_PUBLIC_STORE_SLUG=nishcrafts, EXPO_PUBLIC_API_USE_LAN=true, Mac IP in EXPO_PUBLIC_API_HOST"
echo "  3. Re-login on phone (production MPIN — not local seed)"
echo "  4. Store desk Products tab pull-to-refresh if needed"
