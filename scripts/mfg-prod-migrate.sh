#!/usr/bin/env bash
# Manufacturing-only DB migrations — safe pre-flight check + idempotent apply.
#
# Usage:
#   bash scripts/mfg-prod-migrate.sh --check          # read-only: show pending/applied
#   bash scripts/mfg-prod-migrate.sh --apply          # run pending SQL files only
#   DATABASE_URL=postgresql://... bash scripts/mfg-prod-migrate.sh --check
#
# All SQL files use IF NOT EXISTS / ADD VALUE IF NOT EXISTS — safe to re-run.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
MIG_DIR="$ROOT/packages/database/prisma/migrations"
LOG_TABLE="manufacture._sql_migrations"

# Load .env (POSTGRES_* or DATABASE_URL)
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

# name|probe_sql|notes (probe 't' = schema already present; empty probe = log table only)
MIGRATIONS=(
  "manual_manufacture_core_permissions.sql|SELECT EXISTS (SELECT 1 FROM identity.permissions WHERE code='manufacture.read')|Core manufacture.read/manage/PO/sales permissions"
  "manual_manufacture_finance_extensions.sql|SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='manufacture' AND table_name='interest_slabs')|Interest slabs, sales schemes, credit notes"
  "manual_scheme_free_variant.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='manufacture' AND table_name='free_item_schemes' AND column_name='free_variant_id')|Free item scheme variant"
  "manual_scheme_reward_gst.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='manufacture' AND table_name='sales_schemes' AND column_name='reward_gst_percent')|Scheme reward GST fields"
  "manual_free_item_schemes.sql|SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='manufacture' AND table_name='free_item_schemes')|Free qty schemes table"
  "manual_tank_lot_fg_link.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='manufacture' AND table_name='production_batches' AND column_name='fg_tenant_product_id')|Tank lot FG link"
  "manual_collect_approve_permission.sql|SELECT EXISTS (SELECT 1 FROM identity.permissions WHERE code='manufacture.sales.collect.approve')|Collect approval permission"
  "manual_gate_pass_exit.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='manufacture' AND table_name='gate_passes' AND column_name='exit_photo_url')|Gate pass exit photo"
  "manual_manufacture_treasury.sql|SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='manufacture' AND table_name='expense_category_defs')|Treasury: expenses approval, income, cash book"
  "manual_expense_role_permissions.sql|SELECT EXISTS (SELECT 1 FROM identity.role_permissions rp JOIN identity.roles r ON r.id=rp.role_id JOIN identity.permissions p ON p.id=rp.permission_id WHERE r.code='MFG_PLANT_MANAGER' AND p.code='manufacture.expense.manage')|Expense role permissions"
  "manual_expense_approval_workflow.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='manufacture' AND table_name='expenses' AND column_name='approval_stage')|Expense 3-level approval_stage + manager/accounts columns"
  "manual_supply_bill_lot_expiry.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='manufacture' AND table_name='supply_bill_lines' AND column_name='lot_no')|Supply bill lot & expiry"
  "manual_manufacture_hrm.sql|SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='manufacture' AND table_name='departments')|HRM: departments, shifts, attendance, payroll"
  "manual_hrm_role_permissions.sql|SELECT EXISTS (SELECT 1 FROM identity.role_permissions rp JOIN identity.roles r ON r.id=rp.role_id JOIN identity.permissions p ON p.id=rp.permission_id WHERE r.code='MFG_HR_MANAGER' AND p.code='manufacture.hrm.manage')|HRM role permissions"
  "manual_manufacture_hrm_advanced.sql|SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='manufacture' AND table_name='leave_types')|HRM advanced: leave, advances, exit, photos"
  "manual_leave_policies.sql|SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='manufacture' AND table_name='leave_policies')|HRM leave policies: role + designation allotted days"
  "manual_manufacture_hrm_geo.sql|SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='manufacture' AND table_name='field_location_logs')|HRM geo: factory geofence + field route pings"
  "manual_manufacture_hrm_attendance_v2.sql|SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='manufacture' AND table_name='attendance_punches')|HRM attendance v2: punches, devices, face, corrections, work sites"
  "manual_hrm_attendance_permissions.sql|SELECT EXISTS (SELECT 1 FROM identity.role_permissions rp JOIN identity.roles r ON r.id=rp.role_id JOIN identity.permissions p ON p.id=rp.permission_id WHERE r.code='MFG_SALES_EXEC' AND p.code='manufacture.hrm.attendance.self')|HRM attendance self/approve permissions"
  "manual_hrm_face_descriptor.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='manufacture' AND table_name='employee_face_enrollments' AND column_name='descriptor_json')|HRM free local face descriptor"
  "manual_mfg_employee_hrm_login.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='identity' AND table_name='users' AND column_name='mpin_must_change')|Employee HRM login: MPIN must-change + MFG_EMPLOYEE role"
  "manual_warehouse_stock_transfer.sql|SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='manufacture' AND table_name='stock_transfers')|Multi-state warehouse GST + stock transfers + staff roles"
  "manual_warehouse_prisma_enum_fix.sql|SELECT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace WHERE n.nspname='identity' AND t.typname='WarehouseKind')|Prisma enum name fix (WarehouseKind, stock transfer enums)"
  "manual_stock_transfer_transit_hub.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='manufacture' AND table_name='stock_transfers' AND column_name='transit_warehouse_id')|Stock transfer transit warehouse ledger link"
  "manual_stock_transfer_line_lot.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='manufacture' AND table_name='stock_transfer_lines' AND column_name='lot_no')|Stock transfer line lot/expiry traceability"
  "manual_variant_image_url.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='catalog' AND table_name='tenant_product_variants' AND column_name='image_url')|Variant-level product image URL"
  "manual_stock_transfer_gate_track.sql|SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='manufacture' AND table_name='stock_transfer_location_pings')|Stock transfer gate pass + driver location tracking"
  "manual_retail_branches.sql|SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='manufacture' AND table_name='retail_branches')|Retail branches Phase 1 — profiles, staff, branch sales"
  "manual_retail_branches_phase2.sql|SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='manufacture' AND table_name='retail_branch_incentive_runs')|Retail branches Phase 2 — incentives, stock audit, commission"
  "manual_retail_branches_phase3.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='manufacture' AND table_name='retail_branch_incentive_runs' AND column_name='payroll_run_id')|Retail branches Phase 3 — payroll push, TDS, compliance"
  "manual_retail_branches_phase4.sql|SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='manufacture' AND table_name='retail_branch_day_closes')|Retail branches Phase 4 — day close, branch expenses, dashboard"
  "manual_retail_branches_phase5.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='manufacture' AND table_name='retail_branches' AND column_name='branch_profile')|Retail branches Phase 5 — profile, staff approval, stock requests"
  "manual_branch_role_permissions.sql|SELECT EXISTS (SELECT 1 FROM identity.role_permissions rp JOIN identity.roles r ON r.id=rp.role_id JOIN identity.permissions p ON p.id=rp.permission_id WHERE r.code='MFG_EMPLOYEE' AND p.code='manufacture.branch.sales')|Branch role permissions for staff & managers"
  "manual_branch_manager_role.sql|SELECT EXISTS (SELECT 1 FROM identity.role_permissions rp JOIN identity.roles r ON r.id=rp.role_id JOIN identity.permissions p ON p.id=rp.permission_id WHERE r.code='MFG_BRANCH_MANAGER' AND p.code='manufacture.branch.manage')|MFG_BRANCH_MANAGER role permissions"
  "manual_branch_stock_receive.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='manufacture' AND table_name='retail_branch_stock_requests' AND column_name='receive_receipt')|Branch stock request receive + damage receipt"
  "manual_branch_auditor.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='manufacture' AND table_name='retail_branch_stock_audits' AND column_name='accountant_approved_at')|Branch auditor: two-step audit approval + travel claims"
  "manual_fleet_vehicles.sql|SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='manufacture' AND table_name='fleet_vehicles')|Fleet vehicles, odometer logs, maintenance"
  "manual_branch_ops.sql|SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='manufacture' AND table_name='branch_ops_catalog')|Branch tools & hygiene catalog + logs"
  "manual_branch_ops_catalog_legal_entity.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='manufacture' AND table_name='branch_ops_catalog' AND column_name='legal_entity_id')|Branch ops catalog — legal entity scope (child company / all outlets)"
  "manual_field_rep.sql|SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='manufacture' AND table_name='field_cash_handovers')|Field cash handover, fleet assignment, supply bill field link"
  "manual_field_routes.sql|SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='manufacture' AND table_name='field_routes')|Field sales routes (shop beats)"
  "manual_mfg_sales_exec_field_desk.sql|SELECT EXISTS (SELECT 1 FROM identity.role_permissions rp JOIN identity.roles r ON r.id=rp.role_id JOIN identity.permissions p ON p.id=rp.permission_id WHERE r.code='MFG_SALES_EXEC' AND p.code='manufacture.field.desk')|MFG_SALES_EXEC field mobile desk permissions"
  "20260921120000_retail_branch_counter_sessions/migration.sql|SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='manufacture' AND table_name='retail_branch_counter_sessions')|Per-operator branch counter sessions"
  "manual_retail_counter_treasury_patch.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='manufacture' AND table_name='retail_branch_counter_sessions' AND column_name='cash_ledger_posted_at')|Counter cash ledger posted + treasury bank columns"
  "manual_cash_transfer_account_enum.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='manufacture' AND table_name='cash_transfers' AND column_name='to_account' AND udt_name='ManufactureCashAccount')|cash_transfers account columns → ManufactureCashAccount enum"
  "manual_retail_split_pay_employee_discount.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='manufacture' AND table_name='retail_discount_codes' AND column_name='employee_id')|Retail discount codes — staff coupon + max_uses / use_count + SPLIT payment mode"
  "20261028120000_retail_discount_flat_amount/migration.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='manufacture' AND table_name='retail_discount_codes' AND column_name='discount_amount')|Retail discount codes — flat ₹ discount_amount (percent OR amount)"
  "manual_employee_branch_movements.sql|SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='manufacture' AND table_name='employee_branch_movements')|Employee branch transfer & deputation"
  "manual_employee_letters.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='manufacture' AND table_name='employee_letters' AND udt_name='ManufactureHrmLetterType')|HRM offer / appointment letter studio + ref sequences"
  "manual_cash_discount_slabs.sql|SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='manufacture' AND table_name='cash_discount_slabs')|Early payment cash discount"
  "manual_payment_plan_slabs.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='manufacture' AND table_name='cash_discount_slabs' AND column_name='plan_id')|Cash discount linked to payment plans"
  "manual_interest_tiers_settlement.sql|SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='manufacture' AND table_name='interest_slab_tiers')|Tiered interest + settlement + GST"
  "manual_purchase_gst_architecture.sql|SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='master' AND table_name='gst_tax_rules')|Purchase GST classification engine"
  "manual_po_legal_entity.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='manufacture' AND table_name='purchase_orders' AND column_name='buyer_legal_entity_id')|PO buyer/seller legal entity + stock request link"
  "manual_po_inter_company_category.sql|SELECT EXISTS (SELECT 1 FROM pg_enum e JOIN pg_type t ON e.enumtypid=t.oid JOIN pg_namespace n ON t.typnamespace=n.oid WHERE n.nspname='manufacture' AND t.typname='ManufacturePoCategory' AND e.enumlabel='INTER_COMPANY')|PO category INTER_COMPANY (branch stock → child unit)"
  "manual_scheme_reward_auto_apply.sql||DATA: ledger balance recalc (scheme earned)"
  "manual_po_grn_purchase_ledger.sql|SELECT NOT EXISTS (SELECT 1 FROM manufacture.partner_ledger_entries WHERE entry_type='PO_PAYABLE')|DATA: remove PO estimate ledger rows"
)

psql_query() {
  psql_exec -t -A -c "$1" 2>/dev/null | tr -d '[:space:]'
}

ensure_log_table() {
  psql_exec -v ON_ERROR_STOP=1 -c "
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
echo " Manufacturing DB migration — $MODE"
if [[ "$PSQL_VIA_DOCKER" == true ]]; then
  echo " Database: docker:gumasta-db / ${PGDB}"
else
  echo " Database: ${DATABASE_URL%%@*}@***"
fi
echo "═══════════════════════════════════════════════════════════"

ensure_log_table

PENDING=()
APPLIED=()
WARN=()

for entry in "${MIGRATIONS[@]}"; do
  IFS='|' read -r file probe note <<< "$entry"
  path="$MIG_DIR/$file"

  if [[ ! -f "$path" ]]; then
    echo "⚠ MISSING FILE: $file"
    WARN+=("$file")
    continue
  fi

  if is_applied "$file" "$probe"; then
    echo "✓ APPLIED  $file"
    echo "           $note"
    APPLIED+=("$file")
  else
    echo "○ PENDING  $file"
    echo "           $note"
    PENDING+=("$file")
  fi
done

echo ""
echo "Summary: ${#APPLIED[@]} applied, ${#PENDING[@]} pending, ${#WARN[@]} warnings"

if [[ "$MODE" == "--check" ]]; then
  if [[ ${#PENDING[@]} -gt 0 ]]; then
    echo ""
    echo "Run pending migrations:"
    echo "  bash scripts/mfg-prod-migrate.sh --apply"
    exit 2
  fi
  echo ""
  echo "All manufacturing migrations look applied. Safe to deploy API/Web."
  exit 0
fi

# --apply
if [[ ${#PENDING[@]} -eq 0 ]]; then
  echo "Nothing to apply."
  exit 0
fi

echo ""
echo "Applying ${#PENDING[@]} migration(s)..."
for file in "${PENDING[@]}"; do
  echo ""
  echo "── $file ──"
  if [[ "$file" == manual_po_grn_purchase_ledger.sql || "$file" == manual_scheme_reward_auto_apply.sql ]]; then
    echo "  ⚠ Data migration — review output before continuing"
  fi
  run_sql_file "$MIG_DIR/$file"
  log_migration "$file"
done

echo ""
echo "→ Regenerating Prisma client (if pnpm available)..."
if command -v pnpm >/dev/null 2>&1; then
  (cd "$ROOT" && pnpm --filter @gumasta/database db:generate && pnpm --filter @gumasta/database build) || true
fi

echo ""
echo "Re-checking..."
exec "$0" --check
