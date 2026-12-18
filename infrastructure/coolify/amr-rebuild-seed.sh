set -euo pipefail
cd /opt/gumasta

echo "→ Force rebuild web (no cache)"
docker compose -f docker-compose.prod.yml build --no-cache --pull web
docker compose -f docker-compose.prod.yml up -d --no-deps web

echo "→ Patch ecommerce schema columns (idempotent)"
docker compose -f docker-compose.prod.yml exec -T gumasta-db \
  psql -U postgres -d gumasta -v ON_ERROR_STOP=1 -c "
   ALTER TABLE ecommerce.store_settings ADD COLUMN IF NOT EXISTS whatsapp_enabled BOOLEAN NOT NULL DEFAULT false;
   ALTER TABLE ecommerce.store_settings ADD COLUMN IF NOT EXISTS whatsapp_phone_number_id VARCHAR(100);
   ALTER TABLE ecommerce.store_settings ADD COLUMN IF NOT EXISTS whatsapp_business_account_id VARCHAR(100);
   ALTER TABLE ecommerce.store_settings ADD COLUMN IF NOT EXISTS whatsapp_access_token TEXT;
   ALTER TABLE ecommerce.store_settings ADD COLUMN IF NOT EXISTS whatsapp_api_version VARCHAR(20) DEFAULT 'v21.0';
  "

echo "→ Seed AMR via openssl-ready container"
set -a
eval "$(grep -E '^(POSTGRES_USER|POSTGRES_PASSWORD|POSTGRES_DB)=' .env | sed 's/\r$//' | sed 's/^/export /')"
set +a
DBURL="postgresql://${POSTGRES_USER}:${POSTGRES_PASSWORD}@gumasta-db:5432/${POSTGRES_DB:-gumasta}"

docker run --rm --network gumasta_internal \
  -v /opt/gumasta/packages/database:/work \
  -w /work \
  -e DATABASE_URL="$DBURL" \
  node:20-bookworm bash -lc '
    set -e
    apt-get update -qq && apt-get install -y -qq openssl ca-certificates python3 make g++ >/dev/null
    rm -rf node_modules
    npm install --silent @prisma/client@5.22.0 prisma@5.22.0 bcrypt@5.1.1 typescript@5.5.4 tsx@4.19.2
    npx prisma generate --schema=prisma/schema.prisma
    npx tsx prisma/seed-amr-agro-foods.ts
  '

echo "→ Health"
for i in $(seq 1 36); do
  docker compose -f docker-compose.prod.yml ps web | grep -q healthy && break
  sleep 5
done
curl -sS -o /dev/null -w "amr=%{http_code}\n" https://amragrofoods.com/
curl -sS https://amragrofoods.com/ | tr "\n" " " | grep -oE "Farm Fresh Spices|amr-agro-shell|From Farmer|Direct From Farmers" | sort -u
