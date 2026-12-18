#!/usr/bin/env bash
# WhatsApp pending order list → Nish Crafts (or any) admin/ops/packer phones (prod DB + prod .env on VPS).
# Usage: ./scripts/store-wa-broadcast-pending.sh [store_slug]
set -euo pipefail
SLUG="${1:-nishcrafts}"
SSH_KEY="${SSH_KEY:-$HOME/.ssh/coolify}"
HOST="${SSH_HOST:-168.144.69.31}"

ssh -i "$SSH_KEY" "root@$HOST" "bash -s" "$SLUG" <<'REMOTE'
set -euo pipefail
SLUG="$1"
cd /opt/gumasta
set -a && source .env && set +a
PHONE_ID="${WHATSAPP_PHONE_NUMBER_ID:?}"
TOKEN="${WHATSAPP_ACCESS_TOKEN:?}"
VER="${WHATSAPP_API_VERSION:-v22.0}"

PSQL="docker compose -f docker-compose.prod.yml exec -T gumasta-db psql -U postgres -d gumasta -t -A"

TENANT=$($PSQL -c "SELECT tenant_id FROM ecommerce.store_settings WHERE store_slug = '$SLUG' LIMIT 1" | tr -d '[:space:]')
STORE=$($PSQL -c "SELECT store_name FROM ecommerce.store_settings WHERE store_slug = '$SLUG' LIMIT 1" | tr -d '[:space:]')
if [ -z "$TENANT" ]; then echo "Store slug not found: $SLUG"; exit 1; fi

BODY="$STORE · pending orders (open, oldest first)"
BODY="$BODY

"
COUNT=0
while IFS='|' read -r on st pay tot cust dt; do
  [ -z "$on" ] && continue
  COUNT=$((COUNT+1))
  BODY="$BODY• $on | $st | $pay | ₹$tot | $cust | $dt
"
done < <($PSQL -F'|' -c "
  SELECT order_number, status, payment_status, round(total::numeric), left(customer_name, 20), to_char(created_at, 'YYYY-MM-DD')
  FROM ecommerce.store_orders WHERE tenant_id = '$TENANT'::uuid
  AND status NOT IN ('DELIVERED','CANCELLED')
  ORDER BY created_at ASC LIMIT 20")

if [ "$COUNT" -eq 0 ]; then BODY="${BODY}No open orders.
"; fi
BODY="${BODY}
Reply ORDERS or PENDING on WhatsApp for live list."

SENT=0
while read -r mobile; do
  [ -z "$mobile" ] && continue
  d=$(echo "$mobile" | tr -cd '0-9')
  last10="${d: -10}"
  if [[ "$last10" == 91* ]]; then
    to="91${last10:2}"
  elif [[ "$last10" =~ ^[6-9][0-9]{9}$ ]]; then
    to="91${last10}"
  else
    to="91${last10}"
  fi
  payload=$(python3 -c "import json,sys; print(json.dumps({'messaging_product':'whatsapp','to':sys.argv[1],'type':'text','text':{'preview_url':False,'body':sys.argv[2]}}))" "$to" "$BODY")
  code=$(curl -sS -o /tmp/wa-pending.json -w "%{http_code}" \
    -X POST "https://graph.facebook.com/${VER}/${PHONE_ID}/messages" \
    -H "Authorization: Bearer ${TOKEN}" \
    -H "Content-Type: application/json" \
    -d "$payload")
  echo "→ $to HTTP $code"
  cat /tmp/wa-pending.json
  echo
  SENT=$((SENT+1))
done < <($PSQL -c "
  SELECT DISTINCT u.mobile FROM identity.users u
  JOIN identity.user_roles ur ON ur.user_id = u.id
  JOIN identity.roles r ON r.id = ur.role_id
  WHERE u.tenant_id = '$TENANT'::uuid AND u.deleted_at IS NULL AND u.mobile IS NOT NULL
  AND r.code IN ('TENANT_ADMIN','STORE_OPERATIONS','FULFILLMENT')")

echo "Done: $SENT messages for $SLUG ($COUNT orders listed)"
REMOTE
