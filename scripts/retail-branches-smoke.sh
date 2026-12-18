#!/usr/bin/env bash
# Retail branches API smoke test
# Usage: ./scripts/retail-branches-smoke.sh
# Env: BASE_URL, MFG_MOBILE (default 9876543210), MFG_MPIN (default 3210)

set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:3000/api/v1}"
MOBILE="${MFG_MOBILE:-9876543210}"
MPIN="${MFG_MPIN:-3210}"

PASS=0
FAIL=0

green() { printf '\033[0;32m✓ %s\033[0m\n' "$1"; }
red() { printf '\033[0;31m✗ %s\033[0m\n' "$1"; }

check() {
  local name="$1"
  local code="$2"
  if [[ "$code" == "200" || "$code" == "201" ]]; then
    green "$name (HTTP $code)"
    PASS=$((PASS + 1))
  else
    red "$name (HTTP $code)"
    FAIL=$((FAIL + 1))
  fi
}

echo "=== Retail Branches API Smoke Test ==="
echo "Base: $BASE_URL"
echo ""

LOGIN_RESP=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/manufacturing/auth/login" \
  -H "Content-Type: application/json" \
  -d "{\"mobile\":\"$MOBILE\",\"mpin\":\"$MPIN\"}")
CODE=$(echo "$LOGIN_RESP" | tail -1)
BODY=$(echo "$LOGIN_RESP" | sed '$d')
check "POST /manufacturing/auth/login" "$CODE"

TOKEN=$(echo "$BODY" | python3 -c "
import sys, json
d = json.load(sys.stdin)
inner = d.get('data', d)
print(inner.get('accessToken') or inner.get('token') or inner.get('data', {}).get('accessToken', ''))
" 2>/dev/null || true)

if [[ -z "$TOKEN" ]]; then
  red "Could not extract manufacturing access token"
  exit 1
fi

AUTH="Authorization: Bearer $TOKEN"
MFG="/manufacturing"

endpoints=(
  "GET $MFG/branches/config"
  "GET $MFG/retail-branches/dashboard"
  "GET $MFG/retail-branches/health-alerts"
  "GET $MFG/retail-branches/transfer-planner"
  "GET $MFG/retail-branches/reports/budget-vs-actual"
  "GET $MFG/retail-branches/deploy-readiness"
  "GET $MFG/retail-branches/filing-calendar"
  "GET $MFG/retail-branches/reorder-suggestions"
  "GET $MFG/retail-branches/analytics"
  "GET $MFG/retail-branches/partner-scorecards"
)

for ep in "${endpoints[@]}"; do
  METHOD="${ep%% *}"
  PATH="${ep#* }"
  if [[ "$METHOD" == "GET" ]]; then
    CODE=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL$PATH" -H "$AUTH")
    check "$METHOD $PATH" "$CODE"
  fi
done

echo ""
if [[ $FAIL -eq 0 ]]; then
  green "All $PASS retail branch checks passed"
  exit 0
else
  red "$FAIL failed, $PASS passed"
  exit 1
fi
