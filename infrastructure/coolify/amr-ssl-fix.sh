#!/usr/bin/env bash
# Fix amragrofoods.com SSL — Traefik must serve Let's Encrypt, not "TRAEFIK DEFAULT CERT"
set -euo pipefail
cd /opt/gumasta

AMR_DOMAIN="${AMR_DOMAIN:-amragrofoods.com}"

echo "→ Redeploy web + api (pick up Traefik labels for ${AMR_DOMAIN})"
docker compose -f docker-compose.prod.yml up -d --build web api

echo "→ Coolify FQDN list (LE cert trigger)"
docker exec coolify-db psql -U coolify coolify -c \
  "UPDATE applications SET fqdn=regexp_replace(fqdn, ',https://${AMR_DOMAIN}', '', 'g') WHERE uuid='y107g9xz116p8nifhv472rm2';
   UPDATE applications SET fqdn=fqdn || ',https://${AMR_DOMAIN},https://www.${AMR_DOMAIN}'
   WHERE uuid='y107g9xz116p8nifhv472rm2' AND fqdn NOT LIKE '%${AMR_DOMAIN}%';" \
  2>/dev/null || true

echo "→ Wait for healthy..."
for i in $(seq 1 30); do
  docker compose -f docker-compose.prod.yml ps web | grep -q healthy && break
  sleep 5
done

echo "→ HTTP (ACME challenge path must reach Traefik)"
curl -sS -o /dev/null -w "http=%{http_code}\n" -H "Host: ${AMR_DOMAIN}" http://127.0.0.1/ || true

echo "→ Trigger HTTPS (Let's Encrypt)"
curl -sS -o /dev/null -w "https=%{http_code}\n" --max-time 15 "https://${AMR_DOMAIN}/" -k || true
sleep 8
curl -sS -o /dev/null -w "https2=%{http_code}\n" --max-time 15 "https://${AMR_DOMAIN}/" || true

echo "→ Certificate check"
echo | openssl s_client -connect "${AMR_DOMAIN}:443" -servername "${AMR_DOMAIN}" 2>/dev/null \
  | openssl x509 -noout -subject -issuer 2>/dev/null || echo "  (could not read cert yet)"

echo "→ If issuer still 'TRAEFIK DEFAULT CERT':"
echo "  1. DNS A record ${AMR_DOMAIN} → 168.144.69.31 (and www)"
echo "  2. Port 80 open on firewall (ACME HTTP-01)"
echo "  3. Coolify → app → Domains → add ${AMR_DOMAIN}"
echo "  4. Chrome: chrome://net-internals/#hsts → Delete ${AMR_DOMAIN} (HSTS cache)"
