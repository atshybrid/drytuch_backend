set -euo pipefail
cd /opt/gumasta
df -h / | tail -1
docker builder prune -f --filter until=72h || true

if grep -q '^CORS_ORIGIN=' .env && ! grep -q amragrofoods.com .env; then
  sed -i "s|^CORS_ORIGIN=\(.*\)|CORS_ORIGIN=\1,https://amragrofoods.com,https://www.amragrofoods.com|" .env
fi
grep ^CORS_ORIGIN= .env | head -1

echo BUILD_WEB
docker compose -f docker-compose.prod.yml up -d --build --no-deps web

echo SEED_AMR
set -a
# shellcheck disable=SC1091
source /dev/stdin <<SRC
$(grep -E '^(POSTGRES_USER|POSTGRES_PASSWORD|POSTGRES_DB)=' .env | sed 's/\r$//')
SRC
set +a
DBURL="postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@gumasta-db:5432/${POSTGRES_DB:-gumasta}"

docker run --rm --network gumasta_internal \
  -v /opt/gumasta/packages/database:/work \
  -w /work \
  -e DATABASE_URL="$DBURL" \
  node:20-bookworm-slim bash -lc '
    set -e
    if [ ! -d node_modules/tsx ]; then
      apt-get update -qq && apt-get install -y -qq openssl python3 make g++ >/dev/null
      npm install --silent @prisma/client@5.22.0 prisma@5.22.0 bcrypt@5.1.1 typescript@5.5.4 tsx@4.19.2
      npx prisma generate --schema=prisma/schema.prisma >/dev/null
    fi
    npx tsx prisma/seed-amr-agro-foods.ts
  '

for i in $(seq 1 40); do
  docker compose -f docker-compose.prod.yml ps web | grep -q healthy && break
  sleep 5
done

curl -sS -o /dev/null -w "amr=%{http_code}\n" https://amragrofoods.com/
curl -sS https://amragrofoods.com/ | tr '\n' ' ' | grep -oE 'Farm Fresh Spices|amr-agro-shell|From Farmer' | sort -u | head
