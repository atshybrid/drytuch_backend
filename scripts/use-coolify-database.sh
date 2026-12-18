#!/usr/bin/env bash
# Point local dev at Coolify production Postgres (SSH tunnel on :5439).
# Updates root .env DATABASE_URL — production data; no wipe/seed.
#
#   bash scripts/use-coolify-database.sh
#   pnpm dev:api
#
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

bash scripts/coolify-db-tunnel.sh sync-env
echo "  Restart API: pnpm dev:api"
echo "  Stop tunnel: bash scripts/coolify-db-tunnel.sh stop"
