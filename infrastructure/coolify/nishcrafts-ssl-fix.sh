#!/usr/bin/env bash
# Fix nishcrafts.in SSL — Traefik must serve Let's Encrypt, not "TRAEFIK DEFAULT CERT"
set -euo pipefail
cd /opt/gumasta

DOMAIN="${DOMAIN:-nishcrafts.in}"

echo "→ Redeploy web + api (Traefik labels for ${DOMAIN})"
docker compose -f docker-compose.prod.yml up -d --force-recreate web api

echo "→ Wait for healthy..."
for i in $(seq 1 30); do
  docker compose -f docker-compose.prod.yml ps web | grep -q healthy && break
  sleep 5
done

echo "→ HTTP (ACME challenge must reach Traefik)"
curl -sS -o /dev/null -w "http=%{http_code}\n" -H "Host: ${DOMAIN}" http://127.0.0.1/ || true

echo "→ Trigger HTTPS (Let's Encrypt)"
for host in "${DOMAIN}" "www.${DOMAIN}"; do
  curl -sS -o /dev/null -w "${host} https=%{http_code}\n" --max-time 15 "https://${host}/" || true
done
sleep 5

echo "→ Certificate check"
for host in "${DOMAIN}" "www.${DOMAIN}"; do
  echo "  ${host}:"
  echo | openssl s_client -connect 127.0.0.1:443 -servername "${host}" 2>/dev/null \
    | openssl x509 -noout -subject -issuer -dates 2>/dev/null || echo "    (could not read cert)"
done

echo "→ If issuer still 'TRAEFIK DEFAULT CERT':"
echo "  1. DNS A ${DOMAIN} → 168.144.69.31 only (remove Hostinger 2.57.91.91)"
echo "  2. Port 80 open (ACME HTTP-01)"
echo "  3. Coolify → Domains → add https://${DOMAIN}"
