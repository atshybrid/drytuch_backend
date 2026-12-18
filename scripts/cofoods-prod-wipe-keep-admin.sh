#!/usr/bin/env bash
# Run ON production server at /opt/gumasta.
# Wipes Cofoods / Vedic Hivery manufacturing operational data; keeps company admin logins only.
#
#   CONFIRM_MFG_DATA_WIPE=YES bash scripts/cofoods-prod-wipe-keep-admin.sh
set -euo pipefail

cd "$(dirname "$0")/.."
COMPOSE="docker compose -f docker-compose.prod.yml"

COFOODS_ADMIN_MOBILE="${COFOODS_ADMIN_MOBILE:-6305919042}"
COFOODS_ADMIN_MPIN="${COFOODS_ADMIN_MPIN:-${COFOODS_ADMIN_MOBILE: -4}}"
# bcrypt for default MPIN (9042) — regenerate if COFOODS_ADMIN_MPIN changes
COFOODS_ADMIN_MPIN_HASH="${COFOODS_ADMIN_MPIN_HASH:-\$2b\$12\$xJVy0gGP3.c30DVKMkt2EexYG44iOa925QsBWL4fcm.xbGLLvUjIS}"

if [[ "${CONFIRM_MFG_DATA_WIPE:-}" != "YES" ]]; then
  echo "REFUSED: This DELETES all manufacturing operational data for the Cofoods tenant."
  echo "KEEPS: company admin ${COFOODS_ADMIN_MOBILE} / MPIN ${COFOODS_ADMIN_MPIN} only."
  echo "REMOVES: branches, sales, stock, HRM, products, other staff logins, etc."
  echo ""
  echo "Backup first:"
  echo "  bash scripts/db-backup.sh --docker-prod"
  echo ""
  echo "Then:"
  echo "  CONFIRM_MFG_DATA_WIPE=YES bash scripts/cofoods-prod-wipe-keep-admin.sh"
  exit 1
fi

echo "═══════════════════════════════════════════════════════════"
echo " Cofoods manufacturing — WIPE data, keep admin logins only"
echo " $(date -Iseconds)"
echo "═══════════════════════════════════════════════════════════"

echo ""
echo "→ Safety backup..."
bash scripts/db-backup.sh --docker-prod

echo ""
echo "→ Step 1: Clear operational data (manufacture + catalog + inventory + CRM + org)"
cat infrastructure/coolify/cofoods-manufacturing-reset-data.sql | \
  $COMPOSE exec -T gumasta-db psql -U postgres -d gumasta -v ON_ERROR_STOP=1

echo ""
echo "→ Step 2: Set company admin mobile + MPIN"
sed -e "s/__ADMIN_MOBILE__/${COFOODS_ADMIN_MOBILE}/g" \
    -e "s|__MPIN_HASH__|${COFOODS_ADMIN_MPIN_HASH}|g" \
  infrastructure/coolify/cofoods-manufacturing-ensure-admin.sql | \
  $COMPOSE exec -T gumasta-db psql -U postgres -d gumasta -v ON_ERROR_STOP=1

echo ""
echo "→ Step 3: Remove branch/staff logins — keep company admin only"
sed "s/__ADMIN_MOBILE__/${COFOODS_ADMIN_MOBILE}/g" \
  infrastructure/coolify/cofoods-manufacturing-prune-users-keep-admin.sql | \
  $COMPOSE exec -T gumasta-db psql -U postgres -d gumasta -v ON_ERROR_STOP=1

echo ""
echo "✅ Wipe complete (no demo seed). Re-login on web/mobile."
echo "   https://cofoods.amoghnya.in/manufacturing/login"
echo "   Admin: ${COFOODS_ADMIN_MOBILE} / MPIN ${COFOODS_ADMIN_MPIN}"
