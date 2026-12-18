#!/usr/bin/env bash
# Run manufacturing migrations on production via docker compose exec (Postgres not on host).
set -euo pipefail
cd /opt/gumasta
COMPOSE="docker compose -f docker-compose.prod.yml"
PSQL="$COMPOSE exec -T gumasta-db psql -U postgres -d gumasta"
MIG_DIR="packages/database/prisma/migrations"
MODE="${1:---check}"

run_psql() {
  $COMPOSE exec -T gumasta-db psql -U postgres -d gumasta "$@"
}

run_sql_file() {
  local file="$1"
  echo "  → applying $(basename "$file")"
  cat "$file" | run_psql -v ON_ERROR_STOP=1
  run_psql -c "INSERT INTO manufacture._sql_migrations (name) VALUES ('$(basename "$file")') ON CONFLICT (name) DO NOTHING;" >/dev/null
}

run_psql -c "CREATE TABLE IF NOT EXISTS manufacture._sql_migrations (
  name varchar(120) PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);" >/dev/null

MIGRATIONS=(
  "manual_manufacture_finance_extensions.sql|SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='manufacture' AND table_name='interest_slabs')"
  "manual_scheme_free_variant.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='manufacture' AND table_name='free_item_schemes' AND column_name='free_variant_id')"
  "manual_scheme_reward_gst.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='manufacture' AND table_name='sales_schemes' AND column_name='reward_gst_percent')"
  "manual_free_item_schemes.sql|SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='manufacture' AND table_name='free_item_schemes')"
  "manual_tank_lot_fg_link.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='manufacture' AND table_name='production_batches' AND column_name='fg_tenant_product_id')"
  "manual_collect_approve_permission.sql|SELECT EXISTS (SELECT 1 FROM identity.permissions WHERE code='manufacture.sales.collect.approve')"
  "manual_gate_pass_exit.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='manufacture' AND table_name='gate_passes' AND column_name='exit_photo_url')"
  "manual_manufacture_treasury.sql|SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='manufacture' AND table_name='expense_category_defs')"
  "manual_expense_role_permissions.sql|SELECT EXISTS (SELECT 1 FROM identity.role_permissions rp JOIN identity.roles r ON r.id=rp.role_id JOIN identity.permissions p ON p.id=rp.permission_id WHERE r.code='MFG_PLANT_MANAGER' AND p.code='manufacture.expense.manage')"
  "manual_supply_bill_lot_expiry.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='manufacture' AND table_name='supply_bill_lines' AND column_name='lot_no')"
  "manual_manufacture_hrm.sql|SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='manufacture' AND table_name='departments')"
  "manual_hrm_role_permissions.sql|SELECT EXISTS (SELECT 1 FROM identity.role_permissions rp JOIN identity.roles r ON r.id=rp.role_id JOIN identity.permissions p ON p.id=rp.permission_id WHERE r.code='MFG_HR_MANAGER' AND p.code='manufacture.hrm.manage')"
  "manual_manufacture_hrm_advanced.sql|SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='manufacture' AND table_name='leave_types')"
  "manual_manufacture_hrm_geo.sql|SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='manufacture' AND table_name='field_location_logs')"
  "manual_manufacture_hrm_attendance_v2.sql|SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='manufacture' AND table_name='attendance_punches')"
  "manual_hrm_attendance_permissions.sql|SELECT EXISTS (SELECT 1 FROM identity.role_permissions rp JOIN identity.roles r ON r.id=rp.role_id JOIN identity.permissions p ON p.id=rp.permission_id WHERE r.code='MFG_SALES_EXEC' AND p.code='manufacture.hrm.attendance.self')"
  "manual_hrm_face_descriptor.sql|SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='manufacture' AND table_name='employee_face_enrollments' AND column_name='descriptor_json')"
  "manual_cash_discount_slabs.sql|SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='manufacture' AND table_name='cash_discount_slabs')"
  "manual_interest_tiers_settlement.sql|SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='manufacture' AND table_name='interest_slab_tiers')"
  "manual_purchase_gst_architecture.sql|SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_schema='master' AND table_name='gst_tax_rules')"
  "manual_scheme_reward_auto_apply.sql|"
  "manual_po_grn_purchase_ledger.sql|SELECT NOT EXISTS (SELECT 1 FROM manufacture.partner_ledger_entries WHERE entry_type='PO_PAYABLE')"
)

echo "Manufacturing migration $MODE (docker exec)"
PENDING=()
for entry in "${MIGRATIONS[@]}"; do
  IFS='|' read -r file probe <<< "$entry"
  logged=$(run_psql -t -A -c "SELECT EXISTS (SELECT 1 FROM manufacture._sql_migrations WHERE name='$file')" | tr -d '[:space:]')
  applied="f"
  if [[ -n "$probe" ]]; then
    applied=$(run_psql -t -A -c "$probe" | tr -d '[:space:]')
  fi
  if [[ "$logged" == "t" || "$applied" == "t" ]]; then
    echo "✓ $file"
  else
    echo "○ PENDING $file"
    PENDING+=("$file")
  fi
done

echo "Pending: ${#PENDING[@]}"
if [[ "$MODE" == "--check" ]]; then
  [[ ${#PENDING[@]} -eq 0 ]] && exit 0 || exit 2
fi

for file in "${PENDING[@]}"; do
  echo ""
  echo "── $file ──"
  run_sql_file "$MIG_DIR/$file"
done

echo "Done."
exec "$0" --check
