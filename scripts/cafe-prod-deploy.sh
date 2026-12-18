#!/usr/bin/env bash
# Cafe mobile backend — migrations + API rebuild (no full platform re-seed).
# Run ON server at /opt/gumasta after rsync.
set -euo pipefail

cd "$(dirname "$0")/.."

echo "═══════════════════════════════════════════════════════════"
echo " Cafe production deploy"
echo " $(date -Iseconds)"
echo "═══════════════════════════════════════════════════════════"

echo ""
echo "→ Step 1: Cafe SQL migrations"
if ! bash scripts/cafe-prod-migrate.sh --check; then
  bash scripts/cafe-prod-migrate.sh --apply
fi

echo ""
echo "→ Step 2: Rebuild & restart API"
docker compose -f docker-compose.prod.yml build api
docker compose -f docker-compose.prod.yml up -d api

echo ""
echo "→ Step 3: Prisma db push (schema sync)"
sleep 5
docker compose -f docker-compose.prod.yml --profile init run --rm db-push

echo ""
echo "→ Step 4: Master Cafe tenant seed"
bash scripts/cafe-prod-seed-master.sh

echo ""
echo "→ Step 5: Health"
sleep 4
curl -sf http://127.0.0.1:3000/api/v1/health/live && echo " API live ✓" || echo " API health failed — check logs"

echo ""
echo "Done. Test login:"
echo "  POST https://api.gumasta.amoghnya.in/api/v1/auth/login/mobile"
echo "  mobile 9848662521 / MPIN 2026 (biller)"
