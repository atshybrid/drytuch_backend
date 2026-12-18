#!/usr/bin/env bash
# Test production Cashfree PG without storing secrets in repo.
# Usage:
#   export CF_CLIENT_ID='your_prod_client_id'
#   export CF_CLIENT_SECRET='your_prod_secret'
#   bash scripts/test-cashfree-prod-sample.sh
set -euo pipefail

CID="${CF_CLIENT_ID:?Set CF_CLIENT_ID}"
SECRET="${CF_CLIENT_SECRET:?Set CF_CLIENT_SECRET}"
TS="$(date +%s)"
LINK_ID="MFG_LIVE_TEST_${TS}"
ORDER_ID="mfg_order_pay_test_${TS}"

echo "=== 1) Key check GET /orders/verify_* (404 = keys OK) ==="
curl -s -w "\nHTTP %{http_code}\n" \
  -H "x-client-id: ${CID}" -H "x-client-secret: ${SECRET}" -H "x-api-version: 2023-08-01" \
  "https://api.cashfree.com/pg/orders/verify_${TS}" | tail -3

echo ""
echo "=== 2) Payment link ₹1 (what branch mobile should use in production) ==="
curl -s -w "\nHTTP %{http_code}\n" -X POST "https://api.cashfree.com/pg/links" \
  -H "Content-Type: application/json" -H "x-api-version: 2023-08-01" \
  -H "x-client-id: ${CID}" -H "x-client-secret: ${SECRET}" \
  -d "{\"link_id\":\"${LINK_ID}\",\"link_amount\":1,\"link_currency\":\"INR\",\"link_purpose\":\"Gumasta sample\",\"customer_details\":{\"customer_phone\":\"9999999999\",\"customer_name\":\"Test\"}}" \
  | tail -5

echo ""
echo "=== 3) Order Pay UPI QR (POST /orders/sessions — often NOT approved) ==="
ORDER_JSON="$(curl -s -X POST "https://api.cashfree.com/pg/orders" \
  -H "Content-Type: application/json" -H "x-api-version: 2025-01-01" \
  -H "x-client-id: ${CID}" -H "x-client-secret: ${SECRET}" \
  -d "{\"order_id\":\"${ORDER_ID}\",\"order_amount\":1,\"order_currency\":\"INR\",\"customer_details\":{\"customer_id\":\"test\",\"customer_phone\":\"9999999999\"}}")"
SESSION="$(printf '%s' "$ORDER_JSON" | python3 -c "import sys,json; print(json.load(sys.stdin).get('payment_session_id',''))" 2>/dev/null || true)"
if [[ -z "$SESSION" ]]; then
  echo "Order create failed: ${ORDER_JSON}"
  exit 0
fi
curl -s -w "\nHTTP %{http_code}\n" -X POST "https://api.cashfree.com/pg/orders/sessions" \
  -H "Content-Type: application/json" -H "x-api-version: 2025-01-01" \
  -H "x-client-id: ${CID}" -H "x-client-secret: ${SECRET}" \
  -d "{\"payment_session_id\":\"${SESSION}\",\"payment_method\":{\"upi\":{\"channel\":\"qrcode\"}}}" \
  | tail -5
