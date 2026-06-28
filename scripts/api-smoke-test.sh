#!/usr/bin/env bash
# Gumasta API smoke test — run: ./scripts/api-smoke-test.sh
# Requires: API running on localhost:3000, curl, python3

set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:3000/api/v1}"
EMAIL="${ADMIN_EMAIL:-admin@gumasta.com}"
PASSWORD="${ADMIN_PASSWORD:-SuperAdmin@123}"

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

echo "=== Gumasta API Smoke Test ==="
echo "Base: $BASE_URL"
echo ""

# 1. Health
CODE=$(curl -s -o /tmp/gumasta-health.json -w "%{http_code}" "$BASE_URL/health/live")
check "GET /health/live" "$CODE"

# 2. Login
LOGIN_RESP=$(curl -s -w "\n%{http_code}" -X POST "$BASE_URL/auth/login" \
  -H "Content-Type: application/json" \
  -d "{\"email\":\"$EMAIL\",\"password\":\"$PASSWORD\"}")
CODE=$(echo "$LOGIN_RESP" | tail -1)
BODY=$(echo "$LOGIN_RESP" | sed '$d')
check "POST /auth/login" "$CODE"

TOKEN=$(echo "$BODY" | python3 -c "
import sys, json
d = json.load(sys.stdin)
inner = d.get('data', {})
# Response: data.data.tokens.accessToken
tokens = inner.get('data', {}).get('tokens', {})
if tokens.get('accessToken'):
    print(tokens['accessToken'])
elif inner.get('accessToken'):
    print(inner['accessToken'])
else:
    print(inner.get('data', {}).get('accessToken', ''))
" 2>/dev/null || true)

if [[ -z "$TOKEN" ]]; then
  red "Could not extract accessToken — check login response"
  FAIL=$((FAIL + 1))
  echo ""
  echo "Result: $PASS passed, $FAIL failed"
  exit 1
fi

green "Access token received"
AUTH="Authorization: Bearer $TOKEN"

# 3. Profile
CODE=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/auth/profile" -H "$AUTH")
check "GET /auth/profile" "$CODE"

# 4. Tenants (get demo tenant id for partner APIs)
TENANTS_RESP=$(curl -s -w "\n%{http_code}" "$BASE_URL/tenants" -H "$AUTH")
CODE=$(echo "$TENANTS_RESP" | tail -1)
TENANTS_BODY=$(echo "$TENANTS_RESP" | sed '$d')
check "GET /tenants" "$CODE"

TENANT_ID=$(echo "$TENANTS_BODY" | python3 -c "
import sys, json
d = json.load(sys.stdin)
items = d.get('data', {})
if isinstance(items, dict):
    items = items.get('data', items.get('items', []))
if not isinstance(items, list):
    items = items if isinstance(items, list) else []
for t in items:
    if t.get('businessName') == 'Ramesh Agro Agencies' or t.get('email') == 'demo@rameshagro.com':
        print(t['id'])
        break
else:
    if items:
        print(items[0]['id'])
" 2>/dev/null || true)

# 5. Industries
CODE=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/industries" -H "$AUTH")
check "GET /industries" "$CODE"

# 6. Global product search
CODE=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/catalog/global-products/search?q=salt" -H "$AUTH")
check "GET /catalog/global-products/search?q=salt" "$CODE"

# 7. Partners (tenant-scoped — needs x-tenant-id header)
if [[ -n "$TENANT_ID" ]]; then
  CODE=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/partners" -H "$AUTH" -H "x-tenant-id: $TENANT_ID")
  check "GET /partners (x-tenant-id)" "$CODE"
else
  red "GET /partners — skipped (no tenant id)"
  FAIL=$((FAIL + 1))
fi

# 8. Brands
CODE=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/master/brands" -H "$AUTH")
check "GET /master/brands" "$CODE"

# 9. Categories tree
CODE=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/master/categories/tree" -H "$AUTH")
check "GET /master/categories/tree" "$CODE"

# 10. Territories
CODE=$(curl -s -o /dev/null -w "%{http_code}" "$BASE_URL/territories/states" -H "$AUTH")
check "GET /territories/states" "$CODE"

echo ""
if [[ $FAIL -eq 0 ]]; then
  green "All $PASS tests passed"
  exit 0
else
  red "$FAIL failed, $PASS passed"
  exit 1
fi
