#!/usr/bin/env bash
# Idempotent: set Cofoods / Vedic Hivery manufacturing company admin mobile + MPIN (no data wipe).
# Run on VPS: bash infrastructure/coolify/cofoods-ensure-admin-prod.sh
#
# Defaults match seed-mfg-staging owner: 9876543210 / 3210
set -euo pipefail
cd /opt/gumasta

COFOODS_ADMIN_MOBILE="${COFOODS_ADMIN_MOBILE:-9876543210}"
COFOODS_ADMIN_MPIN="${COFOODS_ADMIN_MPIN:-3210}"

echo "→ Hash MPIN (bcrypt)"
COFOODS_ADMIN_MPIN_HASH="$(
  docker run --rm -v /opt/gumasta/packages/database:/w -w /w node:20-bookworm bash -lc \
    "npm install --silent bcrypt@5.1.1 2>/dev/null; node -e \"console.log(require('bcrypt').hashSync('${COFOODS_ADMIN_MPIN}', 12))\""
)"

COMPOSE="docker compose -f docker-compose.prod.yml"

echo "→ Ensure admin ${COFOODS_ADMIN_MOBILE} on manufacturing tenant"
sed -e "s/__ADMIN_MOBILE__/${COFOODS_ADMIN_MOBILE}/g" \
    -e "s|__MPIN_HASH__|${COFOODS_ADMIN_MPIN_HASH}|g" \
  infrastructure/coolify/cofoods-manufacturing-ensure-admin.sql | \
  $COMPOSE exec -T gumasta-db psql -U postgres -d gumasta -v ON_ERROR_STOP=1

echo "→ Smoke login (same-origin /api)"
curl -sS -o /tmp/mfg-login.json -w "login_http=%{http_code}\n" \
  -H "Host: cofoods.amoghnya.in" \
  -H "Content-Type: application/json" \
  -d "{\"mobile\":\"${COFOODS_ADMIN_MOBILE}\",\"mpin\":\"${COFOODS_ADMIN_MPIN}\"}" \
  http://127.0.0.1/api/v1/manufacturing/auth/login || true
head -c 240 /tmp/mfg-login.json 2>/dev/null; echo
