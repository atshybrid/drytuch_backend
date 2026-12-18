#!/usr/bin/env bash
# Send a Meta WhatsApp template test (reads root .env — does not print secrets).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

if [[ -f .env ]]; then
  set -a
  # shellcheck disable=SC1091
  source .env
  set +a
fi

TO="${1:-9502337775}"
NAME="${2:-nani}"
TEMPLATE="${WHATSAPP_HELLO_TEST_TEMPLATE:-hello_test}"
LANG="${WHATSAPP_HELLO_TEST_LANG:-en}"
API_VER="${WHATSAPP_API_VERSION:-v22.0}"
PHONE_ID="${WHATSAPP_PHONE_NUMBER_ID:?Set WHATSAPP_PHONE_NUMBER_ID in .env}"
TOKEN="${WHATSAPP_ACCESS_TOKEN:?Set WHATSAPP_ACCESS_TOKEN in .env}"

# India mobile → E.164 without +
DIGITS="$(echo "$TO" | tr -cd '0-9')"
if [[ ${#DIGITS} -eq 10 ]]; then
  WA_TO="91${DIGITS}"
elif [[ ${#DIGITS} -eq 12 && "$DIGITS" == 91* ]]; then
  WA_TO="$DIGITS"
else
  echo "Invalid mobile: $TO" >&2
  exit 1
fi

URL="https://graph.facebook.com/${API_VER}/${PHONE_ID}/messages"
PAYLOAD=$(cat <<EOF
{
  "messaging_product": "whatsapp",
  "recipient_type": "individual",
  "to": "${WA_TO}",
  "type": "template",
  "template": {
    "name": "${TEMPLATE}",
    "language": { "code": "${LANG}" },
    "components": [
      {
        "type": "body",
        "parameters": [{ "type": "text", "text": "${NAME}" }]
      }
    ]
  }
}
EOF
)

echo "Sending template ${TEMPLATE} (${LANG}) → +${WA_TO} (name=${NAME}) …"
RESP_FILE="$(mktemp)"
CODE=$(curl -sS -o "$RESP_FILE" -w "%{http_code}" -X POST "$URL" \
  -H "Authorization: Bearer ${TOKEN}" \
  -H "Content-Type: application/json" \
  -d "$PAYLOAD")
BODY=$(cat "$RESP_FILE")
rm -f "$RESP_FILE"
echo "$BODY" | python3 -m json.tool 2>/dev/null || echo "$BODY"
if [[ "$CODE" != "200" ]]; then
  echo "HTTP $CODE — if language mismatch, try WHATSAPP_HELLO_TEST_LANG=en_US" >&2
  exit 1
fi
echo "OK (HTTP $CODE)"
