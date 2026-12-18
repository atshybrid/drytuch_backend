#!/usr/bin/env bash
# Configure Coolify application metadata for Gumasta (run on Droplet as root)
set -euo pipefail

APP_UUID="y107g9xz116p8nifhv472rm2"
COMPOSE_FILE="/docker-compose.prod.yml"
PLATFORM_UI="${PLATFORM_UI:-gumasta.amoghnya.in}"
PLATFORM_API="${PLATFORM_API:-api.gumasta.amoghnya.in}"
TENANT_DOMAIN="${TENANT_DOMAIN:-drytuch.com}"

echo "→ Coolify app → Docker Compose + domains..."
docker exec coolify-db psql -U coolify coolify -c \
  "UPDATE applications
   SET build_pack='dockercompose',
       docker_compose_location='${COMPOSE_FILE}',
       base_directory='/',
       ports_exposes='3000,3100',
       fqdn='https://${PLATFORM_UI},https://${PLATFORM_API},https://${TENANT_DOMAIN}',
       status='running',
       health_check_path='/api/v1/health/live',
       health_check_port='3000'
   WHERE uuid='${APP_UUID}';"

echo "→ DNS pointing (at your registrar):"
echo "  A   ${PLATFORM_UI}       → 168.144.69.31"
echo "  A   ${PLATFORM_API}   → 168.144.69.31"
echo "  A   ${TENANT_DOMAIN}         → 168.144.69.31  (DryTuch custom domain)"
echo "  A   *.${PLATFORM_UI} → 168.144.69.31  (optional: tenants without custom domain)"
echo "  Coolify Traefik issues Let's Encrypt HTTPS automatically."
echo ""
echo "  UI:        https://${PLATFORM_UI}"
echo "  API:       https://${PLATFORM_API}/api/v1/health/live"
echo "  DryTuch:   https://${TENANT_DOMAIN}"
echo "  SuperAdmin: https://${PLATFORM_UI}/superadmin/login"
