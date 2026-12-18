#!/usr/bin/env bash
# Cafe / office canteen DB migrations — idempotent, safe to re-run.
#
#   bash scripts/cafe-prod-migrate.sh --check
#   bash scripts/cafe-prod-migrate.sh --apply
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
MIG_DIR="$ROOT/packages/database/prisma/migrations"
LOG_TABLE="cafe._sql_migrations"

if [[ -f "$ROOT/.env" ]]; then
  set -a
  # shellcheck disable=SC1091
  source "$ROOT/.env"
  set +a
fi

COMPOSE_FILE="$ROOT/docker-compose.prod.yml"
PSQL_VIA_DOCKER=false
PGUSER="${POSTGRES_USER:-postgres}"
PGDB="${POSTGRES_DB:-gumasta}"

if [[ -z "${DATABASE_URL:-}" ]] && [[ -n "${POSTGRES_PASSWORD:-}" ]] && [[ -f "$COMPOSE_FILE" ]]; then
  PSQL_VIA_DOCKER=true
elif [[ -z "${DATABASE_URL:-}" ]] && [[ -n "${POSTGRES_PASSWORD:-}" ]]; then
  DATABASE_URL="postgresql://${PGUSER}:${POSTGRES_PASSWORD}@127.0.0.1:5432/${PGDB}"
fi

if [[ "$PSQL_VIA_DOCKER" != true ]] && [[ -z "${DATABASE_URL:-}" ]]; then
  echo "ERROR: Set DATABASE_URL or POSTGRES_PASSWORD in .env" >&2
  exit 1
fi

psql_exec() {
  if [[ "$PSQL_VIA_DOCKER" == true ]]; then
    docker compose -f "$COMPOSE_FILE" exec -T gumasta-db \
      psql -U "$PGUSER" -d "$PGDB" "$@"
  else
    psql "$DATABASE_URL" "$@"
  fi
}

MODE="${1:---check}"
if [[ "$MODE" != "--check" && "$MODE" != "--apply" ]]; then
  echo "Usage: $0 [--check|--apply]" >&2
  exit 1
fi

MIGRATIONS=(
  "manual_cafe_phase1.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='cafe' AND table_name='cafe_orders' AND column_name='pickup_phase')|Cafe phase 1 — token queue, KOT"
  "manual_cafe_phase3.sql|SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='cafe' AND table_name='cafe_delivery_locations')|Cafe phase 3 — delivery"
  "manual_cafe_staff_wage.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='cafe' AND table_name='cafe_staff' AND column_name='wage_type')|Cafe staff wages"
  "manual_cafe_pass_groups.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='cafe' AND table_name='cafe_menu_items' AND column_name='pass_group')|Meal pass groups"
  "manual_cafe_print_style.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='cafe' AND table_name='cafe_settings' AND column_name='print_style')|Print style (legacy)"
  "20260318120000_cafe_fssai_no/migration.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='cafe' AND table_name='cafe_settings' AND column_name='fssai_no')|FSSAI on cafe settings"
  "20260318143000_cafe_purchases/migration.sql|SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='cafe' AND table_name='cafe_suppliers')|Cafe purchases"
  "20260319120000_cafe_cash_expenses/migration.sql|SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='cafe' AND table_name='cafe_cash_sessions')|Cash sessions, deposits, expenses"
  "20260319143000_cafe_counter_shift/migration.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='cafe' AND table_name='cafe_cash_sessions' AND column_name='status')|Counter shift status"
  "20260319160000_cafe_order_serve_timestamps/migration.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='cafe' AND table_name='cafe_orders' AND column_name='ready_at')|Order ready/served timestamps"
  "20260319123000_cafe_face_attendance/migration.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='cafe' AND table_name='cafe_settings' AND column_name='attendance_geo_enabled')|Face/geo attendance settings"
  "20260319180000_cafe_treasury_ledger/migration.sql|SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='cafe' AND table_name='cafe_treasury_ledger_entries')|Treasury ledger"
  "20260319190000_cafe_counter_per_operator/migration.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='cafe' AND table_name='cafe_cash_sessions' AND column_name='opened_by')|Per-operator counter sessions"
  "20260319193000_cafe_bill_operator/migration.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='cafe' AND table_name='cafe_orders' AND column_name='billed_by_user_id')|Bill operator on orders"
  "manual_cafe_counter_per_operator.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='cafe' AND table_name='cafe_cash_sessions' AND column_name='operator_user_id')|Counter operator linkage"
  "manual_cafe_bank_accounts.sql|SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='cafe' AND table_name='cafe_bank_accounts')|Bank accounts master"
  "manual_cafe_venue_type.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='cafe' AND table_name='cafe_settings' AND column_name='venue_type')|Venue type cafe/hotel/tiffin + scale"
)

psql_query() {
  psql_exec -t -A -c "$1" 2>/dev/null | tr -d '[:space:]'
}

ensure_log_table() {
  psql_exec -v ON_ERROR_STOP=1 -c "
    CREATE SCHEMA IF NOT EXISTS cafe;
    CREATE TABLE IF NOT EXISTS ${LOG_TABLE} (
      name varchar(120) PRIMARY KEY,
      applied_at timestamptz NOT NULL DEFAULT now()
    );
  " >/dev/null
}

is_logged() {
  local file="$1"
  local r
  r="$(psql_query "SELECT EXISTS (SELECT 1 FROM ${LOG_TABLE} WHERE name='${file}')")"
  [[ "$r" == "t" ]]
}

log_migration() {
  local file="$1"
  psql_exec -v ON_ERROR_STOP=1 -c \
    "INSERT INTO ${LOG_TABLE} (name) VALUES ('${file}') ON CONFLICT (name) DO NOTHING;" >/dev/null
}

run_sql_file() {
  local file="$1"
  echo "  → psql -f $(basename "$file")"
  if [[ "$PSQL_VIA_DOCKER" == true ]]; then
    psql_exec -v ON_ERROR_STOP=1 < "$file"
  else
    psql_exec -v ON_ERROR_STOP=1 -f "$file"
  fi
}

is_applied() {
  local file="$1"
  local probe="$2"
  if is_logged "$file"; then
    return 0
  fi
  if [[ -z "$probe" ]]; then
    return 1
  fi
  local result
  result="$(psql_query "$probe" || echo "err")"
  [[ "$result" == "t" ]]
}

echo "═══════════════════════════════════════════════════════════"
echo " Cafe DB migration — $MODE"
if [[ "$PSQL_VIA_DOCKER" == true ]]; then
  echo " Database: docker:gumasta-db / ${PGDB}"
else
  echo " Database: ${DATABASE_URL%%@*}@***"
fi
echo "═══════════════════════════════════════════════════════════"

ensure_log_table

PENDING=()
APPLIED=()

for entry in "${MIGRATIONS[@]}"; do
  IFS='|' read -r file probe note <<< "$entry"
  path="$MIG_DIR/$file"
  if [[ ! -f "$path" ]]; then
    echo "⚠ MISSING FILE: $file"
    continue
  fi
  if is_applied "$file" "$probe"; then
    echo "✓ APPLIED  $file"
    APPLIED+=("$file")
  else
    echo "○ PENDING  $file"
    PENDING+=("$file")
  fi
done

echo ""
echo "Summary: ${#APPLIED[@]} applied, ${#PENDING[@]} pending"

if [[ "$MODE" == "--check" ]]; then
  if [[ ${#PENDING[@]} -gt 0 ]]; then
    exit 2
  fi
  exit 0
fi

if [[ ${#PENDING[@]} -eq 0 ]]; then
  echo "Nothing to apply."
  exit 0
fi

for entry in "${MIGRATIONS[@]}"; do
  IFS='|' read -r file probe note <<< "$entry"
  path="$MIG_DIR/$file"
  if is_applied "$file" "$probe"; then
    continue
  fi
  echo ""
  echo "Applying $file ..."
  run_sql_file "$path"
  log_migration "$file"
done

echo ""
echo "✅ Cafe migrations applied."
