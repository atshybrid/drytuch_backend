#!/usr/bin/env bash
# Manufacturing-only production deploy (no full re-seed).
# Run ON server at /opt/gumasta after code sync.
#
#   bash scripts/mfg-prod-deploy.sh
#   bash scripts/mfg-prod-deploy.sh --skip-migrate   # code-only rebuild
set -euo pipefail

cd "$(dirname "$0")/.."
SKIP_MIGRATE=false
[[ "${1:-}" == "--skip-migrate" ]] && SKIP_MIGRATE=true

echo "═══════════════════════════════════════════════════════════"
echo " Manufacturing production deploy"
echo " $(date -Iseconds)"
echo "═══════════════════════════════════════════════════════════"

if [[ "$SKIP_MIGRATE" != true ]]; then
  echo ""
  echo "→ Step 1: Migration pre-flight"
  if ! bash scripts/mfg-prod-migrate.sh --check; then
    echo ""
    echo "→ Applying pending migrations..."
    bash scripts/mfg-prod-migrate.sh --apply
  fi
else
  echo "→ Skipping migrations (--skip-migrate)"
fi

echo ""
echo "→ Step 2: Build API + Web images"
docker compose -f docker-compose.prod.yml build api web --no-cache

echo ""
echo "→ Step 3: Restart stack"
docker compose -f docker-compose.prod.yml up -d

echo ""
echo "→ Step 4: Prisma schema sync (db-push, no seed)"
sleep 6
docker compose -f docker-compose.prod.yml --profile init run --rm db-push

echo ""
echo "→ Step 5: Health check"
sleep 5
curl -sf http://127.0.0.1:3000/api/v1/health/live && echo " API live ✓" || echo " API health check failed — check logs"

echo ""
docker compose -f docker-compose.prod.yml ps
echo ""
echo "Done. Smoke test:"
echo "  https://cofoods.amoghnya.in/manufacturing/settings/finance"
echo "  https://cofoods.amoghnya.in/manufacturing/gst"
echo "  https://cofoods.amoghnya.in/manufacturing/ledger"
