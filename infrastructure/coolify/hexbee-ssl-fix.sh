#!/usr/bin/env bash
# Fix hexbeefarms.com SSL — Traefik Let's Encrypt (Coolify proxy)
set -euo pipefail
cd /opt/gumasta

HEXBEE_DOMAIN="${HEXBEE_DOMAIN:-hexbeefarms.com}"
WWW="www.${HEXBEE_DOMAIN}"
DEMO="hexbee.gumasta.amoghnya.in"
ACME="/data/coolify/proxy/acme.json"
STAMP="$(date +%Y%m%d%H%M%S)"

echo "→ DNS check (must point to this VPS for LE HTTP-01)"
for h in "${HEXBEE_DOMAIN}" "${WWW}" "${DEMO}"; do
  ip="$(dig +short A "${h}" 2>/dev/null | tail -1 || true)"
  echo "  ${h} → ${ip:-<no A record>}"
done

if [ -f "${ACME}" ]; then
  echo "→ Backup acme.json"
  cp -a "${ACME}" "${ACME}.bak-${STAMP}"
  echo "→ Drop stale ${HEXBEE_DOMAIN} / ${WWW} certs from ACME store (re-issue on next HTTPS hit)"
  python3 - <<PY
import json
p = "${ACME}"
domains = {"${HEXBEE_DOMAIN}", "${WWW}"}
with open(p) as f:
    d = json.load(f)
certs = d["letsencrypt"]["Certificates"]
before = len(certs)
def main_domain(c):
    dom = c.get("domain") or {}
    return dom.get("main") or ""
d["letsencrypt"]["Certificates"] = [
    c for c in certs if main_domain(c) not in domains
]
removed = before - len(d["letsencrypt"]["Certificates"])
with open(p, "w") as f:
    json.dump(d, f, indent=2)
print(f"  removed {removed} certificate(s) for hexbee hosts")
PY
fi

echo "→ Redeploy web + api (Traefik labels for HexBee)"
docker compose -f docker-compose.prod.yml up -d --build web api

echo "→ Coolify FQDN list (helps LE domain registration)"
docker exec coolify-db psql -U coolify coolify -c \
  "UPDATE applications SET fqdn=regexp_replace(fqdn, ',https://${HEXBEE_DOMAIN}', '', 'g') WHERE uuid='y107g9xz116p8nifhv472rm2';
   UPDATE applications SET fqdn=regexp_replace(fqdn, ',https://${WWW}', '', 'g') WHERE uuid='y107g9xz116p8nifhv472rm2';
   UPDATE applications SET fqdn=fqdn || ',https://${HEXBEE_DOMAIN},https://${WWW},https://${DEMO}'
   WHERE uuid='y107g9xz116p8nifhv472rm2' AND fqdn NOT LIKE '%${HEXBEE_DOMAIN}%';" \
  2>/dev/null || true

echo "→ Restart Coolify proxy (reload ACME)"
docker restart coolify-proxy
sleep 10

echo "→ Wait for healthy..."
for i in $(seq 1 36); do
  docker compose -f docker-compose.prod.yml ps web 2>/dev/null | grep -q healthy && break
  sleep 5
done

echo "→ HTTP ACME path (port 80 → Traefik)"
curl -sS -o /dev/null -w "  http ${HEXBEE_DOMAIN}=%{http_code}\n" -H "Host: ${HEXBEE_DOMAIN}" http://127.0.0.1/ || true
curl -sS -o /dev/null -w "  http ${WWW}=%{http_code}\n" -H "Host: ${WWW}" http://127.0.0.1/ || true

echo "→ Trigger HTTPS (Let's Encrypt)"
curl -sS -o /dev/null -w "  https ${HEXBEE_DOMAIN}=%{http_code}\n" --max-time 25 "https://${HEXBEE_DOMAIN}/" || true
sleep 10
curl -sS -o /dev/null -w "  https retry=%{http_code}\n" --max-time 25 "https://${HEXBEE_DOMAIN}/" || true

echo "→ Certificate (public SNI)"
echo | openssl s_client -connect "${HEXBEE_DOMAIN}:443" -servername "${HEXBEE_DOMAIN}" 2>/dev/null \
  | openssl x509 -noout -subject -issuer -dates 2>/dev/null || echo "  (could not read cert — check DNS / firewall)"

echo "→ Certificate (local Traefik, SNI ${HEXBEE_DOMAIN})"
echo | openssl s_client -connect 127.0.0.1:443 -servername "${HEXBEE_DOMAIN}" 2>/dev/null \
  | openssl x509 -noout -subject -issuer -dates 2>/dev/null || true

echo "→ Recent Traefik ACME log lines"
docker logs coolify-proxy 2>&1 | tail -30 | grep -iE 'hexbee|hexbeefarms|acme|certificate|error' || docker logs coolify-proxy 2>&1 | tail -15

echo ""
echo "If issuer is 'TRAEFIK DEFAULT CERT' or cert missing:"
echo "  1. DNS A: ${HEXBEE_DOMAIN} and ${WWW} → 168.144.69.31 (remove wrong CNAME/proxy)"
echo "  2. UFW/firewall: allow 80 and 443"
echo "→ If www DNS is wrong (CNAME to parking), Traefik LE fails for combined Host() rules."
echo "  Repo docker-compose uses Host(\`${HEXBEE_DOMAIN}\`) only until www A → 168.144.69.31"
echo "  4. Coolify UI → Domains → add ${HEXBEE_DOMAIN}"
