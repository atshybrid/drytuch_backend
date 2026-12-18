#!/usr/bin/env bash
# Renew drytuch.com HTTPS — www.drytuch.com must have DNS A record OR be omitted from Traefik Host() rules.
set -euo pipefail
cd /opt/gumasta

ACME="/data/coolify/proxy/acme.json"
STAMP="$(date +%Y%m%d%H%M%S)"

echo "→ Backup acme.json"
cp -a "${ACME}" "${ACME}.bak-${STAMP}"

echo "→ Drop expired drytuch.com cert from Traefik ACME store (Traefik will re-issue)"
python3 - <<'PY'
import json
p = "/data/coolify/proxy/acme.json"
with open(p) as f:
    d = json.load(f)
certs = d["letsencrypt"]["Certificates"]
before = len(certs)
d["letsencrypt"]["Certificates"] = [
    c for c in certs
    if c.get("domain", {}).get("main") != "drytuch.com"
]
removed = before - len(d["letsencrypt"]["Certificates"])
with open(p, "w") as f:
    json.dump(d, f, indent=2)
print(f"  removed {removed} drytuch.com certificate(s)")
PY

echo "→ Use drytuch.com only in Traefik (skip www until DNS exists)"
sed -i.bak-"${STAMP}" \
  -e 's/Host(`drytuch.com`) || Host(`www.drytuch.com`)/Host(`drytuch.com`)/g' \
  -e 's/(Host(`drytuch.com`) || Host(`www.drytuch.com`))/(Host(`drytuch.com`))/g' \
  docker-compose.prod.yml

echo "→ Redeploy web + api"
docker compose -f docker-compose.prod.yml up -d --force-recreate web api

echo "→ Restart proxy (reload ACME)"
docker restart coolify-proxy
sleep 8

echo "→ Trigger certificate request"
curl -sS -o /dev/null -w "http=%{http_code}\n" -H "Host: drytuch.com" http://127.0.0.1/ || true
curl -sS -o /dev/null -w "https=%{http_code}\n" --max-time 20 -H "Host: drytuch.com" https://127.0.0.1/ -k || true
sleep 5

echo "→ Certificate check (drytuch.com)"
echo | openssl s_client -connect 127.0.0.1:443 -servername drytuch.com 2>/dev/null \
  | openssl x509 -noout -subject -issuer -dates 2>/dev/null || echo "  (could not read cert)"

echo "→ If issuer is still expired or TRAEFIK DEFAULT CERT:"
echo "  Add DNS A www.drytuch.com → 168.144.69.31 and restore www in docker-compose.prod.yml"
