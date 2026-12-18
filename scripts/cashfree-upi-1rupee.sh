#!/usr/bin/env bash
# Generate a real ₹1 Cashfree payment link + UPI QR (same as branch mobile production path).
#
#   export CF_CLIENT_ID='your_client_id'
#   export CF_CLIENT_SECRET='your_secret'
#   export CF_SANDBOX=0          # 0 = production (default), 1 = sandbox test keys
#   bash scripts/cashfree-upi-1rupee.sh
#
# Optional:
#   CF_AMOUNT=1
#   CF_NOTIFY_URL='https://api.gumasta.amoghnya.in/webhooks/cashfree'
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CID="${CF_CLIENT_ID:?Set CF_CLIENT_ID (Payment Gateway → Developers)}"
SECRET="${CF_CLIENT_SECRET:?Set CF_CLIENT_SECRET}"
SANDBOX="${CF_SANDBOX:-0}"
AMOUNT="${CF_AMOUNT:-1}"
NOTIFY="${CF_NOTIFY_URL:-https://api.gumasta.amoghnya.in/webhooks/cashfree}"
TS="$(date +%s)"
LINK_ID="GUM_UPI1_${TS}"

if [[ "$SANDBOX" == "1" ]]; then
  BASE="https://sandbox.cashfree.com/pg"
  echo "Environment: SANDBOX (test keys only)"
else
  BASE="https://api.cashfree.com/pg"
  echo "Environment: PRODUCTION (real ₹${AMOUNT} if someone pays)"
fi

echo ""
echo "=== Keys OK? (HTTP 404 on fake order = good) ==="
curl -s -o /dev/null -w "verify probe HTTP %{http_code}\n" \
  -H "x-client-id: ${CID}" -H "x-client-secret: ${SECRET}" -H "x-api-version: 2023-08-01" \
  "${BASE}/orders/verify_${TS}"

REQ_JSON="$(mktemp)"
RESP_JSON="$(mktemp)"
trap 'rm -f "$REQ_JSON" "$RESP_JSON"' EXIT

python3 - "$LINK_ID" "$AMOUNT" "$NOTIFY" >"$REQ_JSON" <<'PY'
import json, sys
link_id, amount, notify = sys.argv[1], float(sys.argv[2]), sys.argv[3]
print(json.dumps({
    "link_id": link_id,
    "link_amount": amount,
    "link_currency": "INR",
    "link_purpose": "Gumasta terminal UPI test",
    "customer_details": {"customer_phone": "9999999999", "customer_name": "Terminal test"},
    "link_meta": {"notify_url": notify},
}))
PY

echo ""
echo "=== Creating payment link ₹${AMOUNT} ==="
HTTP="$(curl -s -o "$RESP_JSON" -w "%{http_code}" -X POST "${BASE}/links" \
  -H "Content-Type: application/json" -H "x-api-version: 2023-08-01" \
  -H "x-client-id: ${CID}" -H "x-client-secret: ${SECRET}" \
  -d @"$REQ_JSON")"

if [[ "$HTTP" != "200" && "$HTTP" != "201" ]]; then
  echo "FAILED HTTP ${HTTP}"
  python3 -m json.tool "$RESP_JSON" 2>/dev/null || cat "$RESP_JSON"
  exit 1
fi

OUT_DIR="${ROOT}/tmp"
mkdir -p "$OUT_DIR"
PNG="${OUT_DIR}/cashfree-upi-${AMOUNT}rupee-${TS}.png"
INFO="${OUT_DIR}/cashfree-upi-${AMOUNT}rupee-${TS}.txt"

python3 - "$RESP_JSON" "$PNG" "$INFO" "$AMOUNT" <<'PY'
import base64, json, pathlib, sys
resp_path, png_path, info_path, amount = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
body = json.loads(pathlib.Path(resp_path).read_text(encoding="utf-8"))
link_id = body.get("link_id") or ""
link_url = body.get("link_url") or body.get("linkUrl") or ""
status = body.get("link_status") or body.get("linkStatus") or ""
meta = body.get("link_meta") if isinstance(body.get("link_meta"), dict) else {}
qr_b64 = body.get("link_qrcode") or meta.get("link_qrcode") or ""
lines = [
    f"link_id: {link_id}",
    f"link_status: {status}",
    f"amount: ₹{amount}",
    f"pay_in_browser: {link_url}",
]
if qr_b64:
    raw = qr_b64.split(",", 1)[-1] if qr_b64.startswith("data:") else qr_b64
    pathlib.Path(png_path).write_bytes(base64.b64decode(raw))
    lines.append(f"qr_png: {png_path}")
pathlib.Path(info_path).write_text("\n".join(lines) + "\n", encoding="utf-8")
print("\n".join(lines))
if link_url:
    print("\nPhone lo open cheyandi (UPI):", link_url)
if qr_b64:
    print("QR PNG:", png_path)
PY

if command -v open >/dev/null 2>&1 && [[ -f "$PNG" ]]; then
  open "$PNG" 2>/dev/null || true
fi

echo ""
echo "Done — branch mobile kuda same /links flow (Payment link ON unte)."
