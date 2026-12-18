#!/usr/bin/env bash
# Quick verify Gumasta Cursor agent rules + production smoke (optional).
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

echo "=== Cursor rules (.cursor/rules) ==="
ls -1 .cursor/rules/*.mdc | wc -l | xargs echo "rule files:"
for f in .cursor/rules/gumasta-*.mdc; do
  [ -f "$f" ] && echo "  ok $(basename "$f")"
done
[ -f AGENTS.md ] && echo "  ok AGENTS.md"

if [ "${SMOKE_PROD:-0}" = "1" ]; then
  echo ""
  echo "=== Production health ==="
  curl -sf "https://api.gumasta.amoghnya.in/api/v1/health/live" && echo "api.gumasta.amoghnya.in OK"
  curl -sf "https://cofoods.amoghnya.in/api/v1/health/live" && echo "cofoods.amoghnya.in OK"
else
  echo ""
  echo "Tip: SMOKE_PROD=1 $0  # hit live health endpoints"
fi

echo ""
echo "Done."
