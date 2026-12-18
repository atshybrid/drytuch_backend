#!/usr/bin/env bash
# Fix app.cofnaturals.com SSL — Traefik Let's Encrypt (Coolify proxy)
set -euo pipefail
cd /opt/gumasta

COF_DOMAIN="${COF_NATURALS_DOMAIN:-app.cofnaturals.com}"
ACME="/data/coolify/proxy/acme.json"
STAMP="$(date +%Y%m%d%H%M%S)"

echo "→ DNS check (A record must point to this VPS for LE HTTP-01)"
ip="$(dig +short A "${COF_DOMAIN}" 2>/dev/null | tail -1 || true)"
echo "  ${COF_DOMAIN} → ${ip:-<no A record>}"

if [ -f "${ACME}" ]; then
  echo "→ Backup acme.json"
  cp -a "${ACME}" "${ACME}.bak-${STAMP}"
  echo "→ Drop stale ${COF_DOMAIN} cert from ACME store (re-issue on next HTTPS hit)"
  python3 - <<PY
import json
p = "${ACME}"
domains = {"${COF_DOMAIN}"}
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
print(f"  removed {removed} certificate(s) for ${COF_DOMAIN}")
PY
fi

echo "→ Redeploy web + api (Traefik labels for COF Naturals)"
docker compose -f docker-compose.prod.yml up -d --build web api

echo "→ Coolify FQDN list"
docker exec coolify-db psql -U coolify coolify -c \
  "UPDATE applications SET fqdn=fqdn || ',https://${COF_DOMAIN}'
   WHERE uuid='y107g9xz116p8nifhv472rm2' AND fqdn NOT LIKE '%${COF_DOMAIN}%';" \
  2>/dev/null || true

echo "→ Restart Coolify proxy (reload ACME)"
docker restart coolify-proxy
sleep 10

echo "→ Trigger HTTPS (Let's Encrypt)"
curl -sS -o /dev/null -w "  https ${COF_DOMAIN}=%{http_code}\n" --max-time 25 "https://${COF_DOMAIN}/manufacturing/login" || true
sleep 8
curl -sS -o /dev/null -w "  https retry=%{http_code}\n" --max-time 25 "https://${COF_DOMAIN}/manufacturing/login" || true

echo "→ Certificate (public SNI)"
echo | openssl s_client -connect "${COF_DOMAIN}:443" -servername "${COF_DOMAIN}" 2>/dev/null \
  | openssl x509 -noout -subject -issuer -dates 2>/dev/null || echo "  (could not read cert — check DNS / firewall)"

echo ""
echo "Factory login: https://${COF_DOMAIN}/manufacturing/login"
echo "If cert fails: DNS A ${COF_DOMAIN} → VPS IP, ports 80/443 open."
