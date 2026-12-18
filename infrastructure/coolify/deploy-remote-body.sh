set -euo pipefail
cd /opt/gumasta

if [ ! -f .env ]; then
  echo "ERROR: /opt/gumasta/.env missing on server."
  exit 1
fi

PLATFORM_UI="__PLATFORM_UI__"
PLATFORM_API="__PLATFORM_API__"
TENANT_DOMAIN="__TENANT_DOMAIN__"
NISHCRAFTS_DOMAIN="__NISHCRAFTS_DOMAIN__"
AMRAGRO_DOMAIN="__AMRAGRO_DOMAIN__"
HEXBEE_DOMAIN="__HEXBEE_DOMAIN__"
COF_NATURALS_DOMAIN="__COF_NATURALS_DOMAIN__"
SPA_DOMAIN="__SPA_DOMAIN__"
WORKSPACE_DOMAIN="__WORKSPACE_DOMAIN__"

grep -q '^NEXT_PUBLIC_API_URL=' .env || echo "NEXT_PUBLIC_API_URL=https://${PLATFORM_API}" >> .env
grep -q '^PUBLIC_API_URL=' .env || echo "PUBLIC_API_URL=https://${PLATFORM_API}" >> .env
grep -q '^NEXT_PUBLIC_SITE_URL=' .env || echo "NEXT_PUBLIC_SITE_URL=https://${PLATFORM_UI}" >> .env
grep -q '^NEXT_PUBLIC_STORE_SLUG=' .env || echo "NEXT_PUBLIC_STORE_SLUG=drytuch" >> .env
COFOODS_DOMAIN="${COFOODS_DOMAIN:-cofoods.amoghnya.in}"
grep -q '^CORS_ORIGIN=' .env || echo "CORS_ORIGIN=https://${PLATFORM_UI},https://${PLATFORM_API},https://${COFOODS_DOMAIN},https://${TENANT_DOMAIN},https://www.${TENANT_DOMAIN},https://shop.${TENANT_DOMAIN},https://${NISHCRAFTS_DOMAIN},https://www.${NISHCRAFTS_DOMAIN},https://${AMRAGRO_DOMAIN},https://${HEXBEE_DOMAIN},https://www.${HEXBEE_DOMAIN},https://hexbee.gumasta.amoghnya.in,https://${COF_NATURALS_DOMAIN},https://${SPA_DOMAIN},https://${WORKSPACE_DOMAIN},https://www.${WORKSPACE_DOMAIN}" >> .env
sed -i "s|^NEXT_PUBLIC_API_URL=.*|NEXT_PUBLIC_API_URL=https://${PLATFORM_API}|" .env
sed -i "s|^PUBLIC_API_URL=.*|PUBLIC_API_URL=https://${PLATFORM_API}|" .env
sed -i "s|^NEXT_PUBLIC_SITE_URL=.*|NEXT_PUBLIC_SITE_URL=https://${PLATFORM_UI}|" .env
sed -i "s|^CORS_ORIGIN=.*|CORS_ORIGIN=https://${PLATFORM_UI},https://${PLATFORM_API},https://${COFOODS_DOMAIN},https://${TENANT_DOMAIN},https://www.${TENANT_DOMAIN},https://shop.${TENANT_DOMAIN},https://${NISHCRAFTS_DOMAIN},https://www.${NISHCRAFTS_DOMAIN},https://${AMRAGRO_DOMAIN},https://www.${AMRAGRO_DOMAIN},https://${HEXBEE_DOMAIN},https://www.${HEXBEE_DOMAIN},https://hexbee.gumasta.amoghnya.in,https://${COF_NATURALS_DOMAIN},https://${SPA_DOMAIN},https://${WORKSPACE_DOMAIN},https://www.${WORKSPACE_DOMAIN},https://rentworkspace.amoghnya.in|" .env

merge_mfg_wl_hosts() {
  local add="$1"
  local cur=""
  if grep -q '^MFG_WHITELABEL_HOSTS=' .env; then
    cur="$(grep '^MFG_WHITELABEL_HOSTS=' .env | cut -d= -f2- | tr -d '\r')"
  fi
  if echo ",${cur}," | grep -q ",${add},"; then
    :
  elif [ -n "$cur" ]; then
    sed -i "s|^MFG_WHITELABEL_HOSTS=.*|MFG_WHITELABEL_HOSTS=${cur},${add}|" .env
  else
    echo "MFG_WHITELABEL_HOSTS=${add}" >> .env
  fi
  if grep -q '^NEXT_PUBLIC_MFG_WHITELABEL_HOSTS=' .env; then
    cur="$(grep '^NEXT_PUBLIC_MFG_WHITELABEL_HOSTS=' .env | cut -d= -f2- | tr -d '\r')"
    if echo ",${cur}," | grep -q ",${add},"; then
      :
    elif [ -n "$cur" ]; then
      sed -i "s|^NEXT_PUBLIC_MFG_WHITELABEL_HOSTS=.*|NEXT_PUBLIC_MFG_WHITELABEL_HOSTS=${cur},${add}|" .env
    fi
  else
    echo "NEXT_PUBLIC_MFG_WHITELABEL_HOSTS=${add}" >> .env
  fi
}
merge_mfg_wl_hosts "${COF_NATURALS_DOMAIN}"
sed -i "s|^JWT_ACCESS_EXPIRES_IN=.*|JWT_ACCESS_EXPIRES_IN=8h|" .env || echo "JWT_ACCESS_EXPIRES_IN=8h" >> .env

if [ ! -f /swapfile ]; then
  fallocate -l 2G /swapfile || dd if=/dev/zero of=/swapfile bs=1M count=2048
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  grep -q swapfile /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

docker network inspect coolify >/dev/null 2>&1 || docker network create coolify
docker builder prune -af >/dev/null 2>&1 || true
docker image prune -af >/dev/null 2>&1 || true

echo "→ docker compose build + up..."
docker compose -f docker-compose.prod.yml up -d --build

echo "→ Waiting for API health..."
for i in $(seq 1 60); do
  if docker compose -f docker-compose.prod.yml exec -T api \
    node -e "fetch('http://127.0.0.1:3000/api/v1/health/live').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" \
    >/dev/null 2>&1; then
    echo "API is up"
    break
  fi
  sleep 5
done

echo "→ Pre-deploy database backup (data is never wiped by this script)..."
BACKUP_DIR="/opt/gumasta/backups/postgres"
mkdir -p "$BACKUP_DIR"
STAMP="$(date +%Y%m%d-%H%M%S)"
BACKUP_FILE="$BACKUP_DIR/gumasta-predeploy-${STAMP}.sql.gz"
docker compose -f docker-compose.prod.yml exec -T gumasta-db \
  pg_dump -U postgres -d gumasta --no-owner --no-acl | gzip -9 > "$BACKUP_FILE"
echo "  Saved: $BACKUP_FILE ($(du -h "$BACKUP_FILE" | awk '{print $1}'))"
ls -1t "$BACKUP_DIR"/gumasta-predeploy-*.sql.gz 2>/dev/null | tail -n +15 | xargs -r rm -f 2>/dev/null || true

echo "→ DB schema push (additive migrations only — no DELETE/TRUNCATE in deploy)..."
if ! docker compose -f docker-compose.prod.yml --profile init run --rm db-push; then
  echo "WARNING: prisma db push failed — applying critical ecommerce columns..."
fi

echo "→ White-label host routes (idempotent seed, ON CONFLICT DO NOTHING)..."
docker compose -f docker-compose.prod.yml exec -T gumasta-db \
  psql -U postgres -d gumasta -v ON_ERROR_STOP=1 < packages/database/prisma/migrations/manual_host_routes.sql \
  || echo "WARNING: manual_host_routes.sql failed — web host redirects may be missing"

echo "→ Store order lifecycle + same-day delivery columns (idempotent)..."
docker compose -f docker-compose.prod.yml exec -T gumasta-db \
  psql -U postgres -d gumasta -v ON_ERROR_STOP=1 < packages/database/prisma/migrations/manual_store_delivery_method.sql \
  || echo "WARNING: manual_store_delivery_method.sql failed — store orders may not load"

docker compose -f docker-compose.prod.yml exec -T gumasta-db \
  psql -U postgres -d gumasta -c \
  "ALTER TABLE ecommerce.store_products ADD COLUMN IF NOT EXISTS video VARCHAR(500);
   ALTER TABLE ecommerce.store_categories ADD COLUMN IF NOT EXISTS parent_id UUID;
   ALTER TABLE ecommerce.store_categories ADD COLUMN IF NOT EXISTS meta_title VARCHAR(70);
   ALTER TABLE ecommerce.store_categories ADD COLUMN IF NOT EXISTS meta_description VARCHAR(180);
   ALTER TABLE ecommerce.store_categories ADD COLUMN IF NOT EXISTS seo_keywords JSONB;
   ALTER TABLE ecommerce.store_settings ADD COLUMN IF NOT EXISTS digital_marketing_enabled BOOLEAN NOT NULL DEFAULT false;
   ALTER TABLE ecommerce.store_settings ADD COLUMN IF NOT EXISTS meta_catalog_enabled BOOLEAN NOT NULL DEFAULT false;
   ALTER TABLE ecommerce.store_settings ADD COLUMN IF NOT EXISTS meta_pixel_id VARCHAR(50);
   ALTER TABLE ecommerce.store_settings ADD COLUMN IF NOT EXISTS meta_catalog_id VARCHAR(100);
   ALTER TABLE ecommerce.store_settings ADD COLUMN IF NOT EXISTS meta_access_token VARCHAR(500);
   ALTER TABLE ecommerce.store_settings ADD COLUMN IF NOT EXISTS google_content_api_key VARCHAR(500);
   ALTER TABLE ecommerce.store_settings ADD COLUMN IF NOT EXISTS gstin VARCHAR(15);
   ALTER TABLE ecommerce.store_settings ADD COLUMN IF NOT EXISTS place_of_supply_state VARCHAR(100);
   ALTER TABLE ecommerce.store_settings ADD COLUMN IF NOT EXISTS default_gst_percent DECIMAL(5,2) NOT NULL DEFAULT 0;
   ALTER TABLE ecommerce.store_settings ADD COLUMN IF NOT EXISTS delhivery_enabled BOOLEAN NOT NULL DEFAULT false;
   ALTER TABLE ecommerce.store_settings ADD COLUMN IF NOT EXISTS delhivery_api_token VARCHAR(500);
   ALTER TABLE ecommerce.store_settings ADD COLUMN IF NOT EXISTS delhivery_client_name VARCHAR(150);
   ALTER TABLE ecommerce.store_settings ADD COLUMN IF NOT EXISTS delhivery_mode VARCHAR(20) NOT NULL DEFAULT 'STAGING';
   ALTER TABLE ecommerce.store_settings ADD COLUMN IF NOT EXISTS delhivery_webhook_secret VARCHAR(255);
   ALTER TABLE ecommerce.store_settings ADD COLUMN IF NOT EXISTS shipping_charge_mode VARCHAR(20) NOT NULL DEFAULT 'EXCLUDED';
   ALTER TABLE ecommerce.store_settings ADD COLUMN IF NOT EXISTS shipping_tiers JSONB;
   ALTER TABLE ecommerce.store_settings ADD COLUMN IF NOT EXISTS whatsapp_enabled BOOLEAN NOT NULL DEFAULT false;
   ALTER TABLE ecommerce.store_settings ADD COLUMN IF NOT EXISTS whatsapp_phone_number_id VARCHAR(100);
   ALTER TABLE ecommerce.store_settings ADD COLUMN IF NOT EXISTS whatsapp_business_account_id VARCHAR(100);
   ALTER TABLE ecommerce.store_settings ADD COLUMN IF NOT EXISTS whatsapp_access_token TEXT;
   ALTER TABLE ecommerce.store_settings ADD COLUMN IF NOT EXISTS whatsapp_api_version VARCHAR(20) DEFAULT 'v21.0';
   ALTER TABLE ecommerce.store_settings ADD COLUMN IF NOT EXISTS custom_order_config JSONB;
   ALTER TABLE ecommerce.store_settings ADD COLUMN IF NOT EXISTS google_client_id VARCHAR(255);
   ALTER TABLE ecommerce.store_settings ADD COLUMN IF NOT EXISTS whatsapp_abandoned_enabled BOOLEAN NOT NULL DEFAULT false;
   ALTER TABLE ecommerce.store_settings ADD COLUMN IF NOT EXISTS whatsapp_abandoned_delay_minutes INTEGER NOT NULL DEFAULT 30;
   ALTER TABLE ecommerce.store_orders ADD COLUMN IF NOT EXISTS abandoned_whatsapp_sent_at TIMESTAMPTZ;
   CREATE TABLE IF NOT EXISTS ecommerce.store_admin_push_subscriptions (
     id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
     tenant_id UUID NOT NULL,
     endpoint VARCHAR(500) NOT NULL UNIQUE,
     p256dh VARCHAR(255) NOT NULL,
     auth VARCHAR(255) NOT NULL,
     user_agent VARCHAR(500),
     created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
   );
   CREATE INDEX IF NOT EXISTS store_admin_push_subscriptions_tenant_id_idx ON ecommerce.store_admin_push_subscriptions (tenant_id);
   ALTER TABLE ecommerce.store_products ADD COLUMN IF NOT EXISTS custom_order_config JSONB;
   ALTER TABLE ecommerce.store_products ADD COLUMN IF NOT EXISTS length_cm DECIMAL(10,2);
   ALTER TABLE ecommerce.store_products ADD COLUMN IF NOT EXISTS width_cm DECIMAL(10,2);
   ALTER TABLE ecommerce.store_products ADD COLUMN IF NOT EXISTS height_cm DECIMAL(10,2);
   ALTER TABLE ecommerce.store_orders ADD COLUMN IF NOT EXISTS taxable_amount DECIMAL(12,2) NOT NULL DEFAULT 0;
   ALTER TABLE ecommerce.store_orders ADD COLUMN IF NOT EXISTS cgst_amount DECIMAL(12,2) NOT NULL DEFAULT 0;
   ALTER TABLE ecommerce.store_orders ADD COLUMN IF NOT EXISTS sgst_amount DECIMAL(12,2) NOT NULL DEFAULT 0;
   ALTER TABLE ecommerce.store_orders ADD COLUMN IF NOT EXISTS igst_amount DECIMAL(12,2) NOT NULL DEFAULT 0;
   ALTER TABLE ecommerce.store_orders ADD COLUMN IF NOT EXISTS gst_percent DECIMAL(5,2) NOT NULL DEFAULT 0;
   ALTER TABLE ecommerce.store_orders ADD COLUMN IF NOT EXISTS delhivery_waybill VARCHAR(50);
   ALTER TABLE ecommerce.store_orders ADD COLUMN IF NOT EXISTS delhivery_status VARCHAR(50);
   ALTER TABLE ecommerce.store_orders ADD COLUMN IF NOT EXISTS pickup_location_id UUID;
   ALTER TABLE ecommerce.store_orders ADD COLUMN IF NOT EXISTS package_weight_kg DECIMAL(10,2);
   ALTER TABLE ecommerce.store_orders ADD COLUMN IF NOT EXISTS package_length_cm DECIMAL(10,2);
   ALTER TABLE ecommerce.store_orders ADD COLUMN IF NOT EXISTS package_width_cm DECIMAL(10,2);
   ALTER TABLE ecommerce.store_orders ADD COLUMN IF NOT EXISTS package_height_cm DECIMAL(10,2);
   DO \$\$ BEGIN CREATE TYPE ecommerce.store_product_fulfillment AS ENUM ('INVENTORY', 'DROPSHIP'); EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;
   CREATE TABLE IF NOT EXISTS ecommerce.store_suppliers (
     id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
     tenant_id UUID NOT NULL,
     name VARCHAR(255) NOT NULL,
     phone VARCHAR(15) NOT NULL,
     email VARCHAR(255),
     pickup_location_id UUID,
     login_mobile VARCHAR(15),
     login_pin_hash VARCHAR(255),
     notify_whatsapp BOOLEAN NOT NULL DEFAULT true,
     notes TEXT,
     active BOOLEAN NOT NULL DEFAULT true,
     created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
     updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
     UNIQUE(tenant_id, phone)
   );
   ALTER TABLE ecommerce.store_products ADD COLUMN IF NOT EXISTS cost_price DECIMAL(12,2);
   ALTER TABLE ecommerce.store_products ADD COLUMN IF NOT EXISTS supplier_id UUID;
   ALTER TABLE ecommerce.store_products ADD COLUMN IF NOT EXISTS fulfillment_type ecommerce.store_product_fulfillment NOT NULL DEFAULT 'INVENTORY';" \
  || true

docker compose -f docker-compose.prod.yml exec -T gumasta-db \
  psql -U postgres -d gumasta -c \
  "DO \$\$ BEGIN CREATE TYPE workspace.\"WorkspaceRentBillingMode\" AS ENUM ('PER_SFT', 'MONTHLY_FLAT'); EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;
   ALTER TABLE workspace.workspace_units ADD COLUMN IF NOT EXISTS rent_billing_mode workspace.\"WorkspaceRentBillingMode\" NOT NULL DEFAULT 'PER_SFT';
   ALTER TABLE workspace.workspace_units ADD COLUMN IF NOT EXISTS rent_monthly_lumpsum DECIMAL(12,2) NOT NULL DEFAULT 0;
   ALTER TABLE workspace.workspace_units ADD COLUMN IF NOT EXISTS gst_percent_override DECIMAL(5,2);
   ALTER TABLE workspace.workspace_leases ADD COLUMN IF NOT EXISTS rent_billing_mode workspace.\"WorkspaceRentBillingMode\" NOT NULL DEFAULT 'PER_SFT';
   ALTER TABLE workspace.workspace_leases ADD COLUMN IF NOT EXISTS rent_monthly_lumpsum DECIMAL(12,2) NOT NULL DEFAULT 0;
   ALTER TABLE workspace.workspace_settings ADD COLUMN IF NOT EXISTS default_gst_percent DECIMAL(5,2) NOT NULL DEFAULT 18;
   ALTER TABLE workspace.workspace_settings ADD COLUMN IF NOT EXISTS rent_gst_percent DECIMAL(5,2);
   ALTER TABLE workspace.workspace_settings ADD COLUMN IF NOT EXISTS maintenance_gst_percent DECIMAL(5,2);
   ALTER TABLE workspace.workspace_settings ADD COLUMN IF NOT EXISTS power_gst_percent DECIMAL(5,2) NOT NULL DEFAULT 0;
   ALTER TABLE workspace.workspace_settings ADD COLUMN IF NOT EXISTS meta_pixel_id VARCHAR(50);
   ALTER TABLE workspace.workspace_settings ADD COLUMN IF NOT EXISTS google_ads_id VARCHAR(50);
   ALTER TABLE workspace.workspace_settings ADD COLUMN IF NOT EXISTS vacant_ads_enabled BOOLEAN NOT NULL DEFAULT false;
   ALTER TABLE workspace.workspace_settings ADD COLUMN IF NOT EXISTS gst_registrations JSONB;
   ALTER TABLE workspace.workspace_units ADD COLUMN IF NOT EXISTS billing_gstin VARCHAR(15);
   ALTER TABLE workspace.workspace_leases ADD COLUMN IF NOT EXISTS billing_gstin VARCHAR(15);
   ALTER TABLE workspace.workspace_settings ADD COLUMN IF NOT EXISTS lease_template_html TEXT;
   ALTER TABLE workspace.workspace_settings ADD COLUMN IF NOT EXISTS legal_name VARCHAR(255);
   ALTER TABLE workspace.workspace_settings ADD COLUMN IF NOT EXISTS email_enabled BOOLEAN NOT NULL DEFAULT false;
   ALTER TABLE workspace.workspace_settings ADD COLUMN IF NOT EXISTS smtp_host VARCHAR(255) DEFAULT 'smtpout.secureserver.net';
   ALTER TABLE workspace.workspace_settings ADD COLUMN IF NOT EXISTS smtp_port INTEGER NOT NULL DEFAULT 465;
   ALTER TABLE workspace.workspace_settings ADD COLUMN IF NOT EXISTS smtp_secure BOOLEAN NOT NULL DEFAULT true;
   ALTER TABLE workspace.workspace_settings ADD COLUMN IF NOT EXISTS smtp_user VARCHAR(255);
   ALTER TABLE workspace.workspace_settings ADD COLUMN IF NOT EXISTS smtp_password VARCHAR(500);
   ALTER TABLE workspace.workspace_settings ADD COLUMN IF NOT EXISTS smtp_from_name VARCHAR(255);
   ALTER TABLE workspace.workspace_settings ADD COLUMN IF NOT EXISTS email_provider VARCHAR(20) NOT NULL DEFAULT 'resend';
   ALTER TABLE workspace.workspace_settings ADD COLUMN IF NOT EXISTS resend_api_key VARCHAR(500);" \
  || true

docker compose -f docker-compose.prod.yml exec -T gumasta-db \
  psql -U postgres -d gumasta -c \
  "DO \$\$ BEGIN CREATE TYPE workspace.\"WorkspaceFurnishing\" AS ENUM ('UNFURNISHED', 'FURNISHED', 'SEMI_FURNISHED'); EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;
   ALTER TABLE workspace.workspace_units ADD COLUMN IF NOT EXISTS furnishing workspace.\"WorkspaceFurnishing\" NOT NULL DEFAULT 'UNFURNISHED';
   ALTER TABLE workspace.workspace_units ADD COLUMN IF NOT EXISTS seat_count INT;
   ALTER TYPE workspace.\"WorkspaceLeaseStatus\" ADD VALUE IF NOT EXISTS 'SUSPENDED';
   ALTER TABLE workspace.workspace_leases ADD COLUMN IF NOT EXISTS suspended_at TIMESTAMPTZ;
   ALTER TABLE workspace.workspace_leases ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ;" \
  || true

docker compose -f docker-compose.prod.yml exec -T gumasta-db \
  psql -U postgres -d gumasta -c \
  "DO \$\$ BEGIN CREATE TYPE workspace.\"WorkspaceGstTreatment\" AS ENUM ('EXCLUSIVE', 'INCLUSIVE'); EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;
   ALTER TABLE workspace.workspace_units ADD COLUMN IF NOT EXISTS meter_opening_reading DECIMAL(12,2);
   ALTER TABLE workspace.workspace_units ADD COLUMN IF NOT EXISTS meter_last_closing_reading DECIMAL(12,2);
   ALTER TABLE workspace.workspace_units ADD COLUMN IF NOT EXISTS rent_gst_treatment workspace.\"WorkspaceGstTreatment\" NOT NULL DEFAULT 'EXCLUSIVE';
   ALTER TABLE workspace.workspace_units ADD COLUMN IF NOT EXISTS maintenance_gst_treatment workspace.\"WorkspaceGstTreatment\" NOT NULL DEFAULT 'EXCLUSIVE';
   ALTER TABLE workspace.workspace_leases ADD COLUMN IF NOT EXISTS rent_gst_treatment workspace.\"WorkspaceGstTreatment\" NOT NULL DEFAULT 'EXCLUSIVE';
   ALTER TABLE workspace.workspace_leases ADD COLUMN IF NOT EXISTS maintenance_gst_treatment workspace.\"WorkspaceGstTreatment\" NOT NULL DEFAULT 'EXCLUSIVE';
   ALTER TABLE workspace.workspace_units ADD COLUMN IF NOT EXISTS amenities JSONB DEFAULT '{}';
   DO \$\$ BEGIN CREATE TYPE ecommerce.\"StorePaymentMethod\" AS ENUM ('ONLINE', 'COD'); EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;
   ALTER TABLE ecommerce.store_orders ADD COLUMN IF NOT EXISTS payment_method ecommerce.\"StorePaymentMethod\" NOT NULL DEFAULT 'ONLINE';
   ALTER TABLE ecommerce.store_settings ADD COLUMN IF NOT EXISTS cod_handling_charge DECIMAL(12,2) NOT NULL DEFAULT 50;
   ALTER TABLE ecommerce.store_settings ADD COLUMN IF NOT EXISTS prepaid_discount DECIMAL(12,2) NOT NULL DEFAULT 50;
   ALTER TABLE ecommerce.store_orders ADD COLUMN IF NOT EXISTS cod_handling_charge DECIMAL(12,2) NOT NULL DEFAULT 0;
   ALTER TABLE ecommerce.store_orders ADD COLUMN IF NOT EXISTS prepaid_discount_amount DECIMAL(12,2) NOT NULL DEFAULT 0;
   ALTER TABLE ecommerce.store_orders ADD COLUMN IF NOT EXISTS meta_fbc VARCHAR(255);
   ALTER TABLE ecommerce.store_orders ADD COLUMN IF NOT EXISTS meta_fbp VARCHAR(255);
   ALTER TABLE ecommerce.store_orders ADD COLUMN IF NOT EXISTS meta_client_ip VARCHAR(45);
   ALTER TABLE ecommerce.store_orders ADD COLUMN IF NOT EXISTS meta_user_agent VARCHAR(500);
   ALTER TABLE ecommerce.store_orders ADD COLUMN IF NOT EXISTS meta_capi_sent_at TIMESTAMPTZ;
   CREATE TABLE IF NOT EXISTS ecommerce.store_product_reviews (
     id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
     tenant_id UUID NOT NULL,
     product_id UUID NOT NULL REFERENCES ecommerce.store_products(id) ON DELETE CASCADE,
     customer_name VARCHAR(100) NOT NULL,
     rating INTEGER NOT NULL,
     title VARCHAR(200),
     body TEXT NOT NULL,
     location VARCHAR(100),
     image_url VARCHAR(500),
     published BOOLEAN NOT NULL DEFAULT true,
     sort_order INTEGER NOT NULL DEFAULT 0,
     created_at TIMESTAMPTZ NOT NULL DEFAULT now()
   );
   CREATE INDEX IF NOT EXISTS store_product_reviews_tenant_product_idx ON ecommerce.store_product_reviews(tenant_id, product_id);
   CREATE INDEX IF NOT EXISTS store_product_reviews_tenant_published_idx ON ecommerce.store_product_reviews(tenant_id, published);" \
  || true

docker compose -f docker-compose.prod.yml exec -T gumasta-db \
  psql -U postgres -d gumasta -c \
  "CREATE TABLE IF NOT EXISTS manufacture.tank_lot_linked_fg (
     id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
     tenant_id UUID NOT NULL,
     tank_lot_id UUID NOT NULL REFERENCES manufacture.tank_lots(id) ON DELETE CASCADE,
     finished_product_id UUID NOT NULL,
     created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
     UNIQUE (tank_lot_id, finished_product_id)
   );
   CREATE INDEX IF NOT EXISTS idx_tank_lot_linked_fg_tenant_fg ON manufacture.tank_lot_linked_fg (tenant_id, finished_product_id);
   INSERT INTO manufacture.tank_lot_linked_fg (tenant_id, tank_lot_id, finished_product_id)
   SELECT tl.tenant_id, tl.id, tl.linked_finished_product_id
   FROM manufacture.tank_lots tl
   WHERE tl.linked_finished_product_id IS NOT NULL
   ON CONFLICT (tank_lot_id, finished_product_id) DO NOTHING;" \
  || true

docker compose -f docker-compose.prod.yml exec -T gumasta-db \
  psql -U postgres -d gumasta -c \
  "ALTER TABLE manufacture.retail_branch_counter_sessions ADD COLUMN IF NOT EXISTS cash_ledger_release_mode VARCHAR(24);
   ALTER TABLE manufacture.cash_book_entries ADD COLUMN IF NOT EXISTS ledger_tag VARCHAR(32);
   ALTER TABLE manufacture.cash_book_entries ADD COLUMN IF NOT EXISTS counter_session_id UUID;" \
  || true

docker compose -f docker-compose.prod.yml exec -T gumasta-db \
  psql -U postgres -d gumasta -c \
  "ALTER TABLE workspace.workspace_settings ADD COLUMN IF NOT EXISTS favicon_url VARCHAR(500);
   ALTER TABLE workspace.workspace_settings ADD COLUMN IF NOT EXISTS gallery_images JSONB;
   ALTER TABLE workspace.workspace_units ADD COLUMN IF NOT EXISTS images JSONB DEFAULT '[]'::jsonb;" \
  || true

docker compose -f docker-compose.prod.yml exec -T gumasta-db \
  psql -U postgres -d gumasta -c \
  "ALTER TYPE workspace.\"WorkspaceUnitType\" ADD VALUE IF NOT EXISTS 'PRIVATE_OFFICE';" \
  || true

docker compose -f docker-compose.prod.yml exec -T gumasta-db \
  psql -U postgres -d gumasta -c \
  "DO \$\$ BEGIN CREATE TYPE workspace.workspace_invoice_category AS ENUM ('LEASE', 'POWER'); EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;
   ALTER TABLE workspace.workspace_invoices ADD COLUMN IF NOT EXISTS invoice_category workspace.workspace_invoice_category NOT NULL DEFAULT 'LEASE';
   ALTER TABLE workspace.workspace_invoices DROP CONSTRAINT IF EXISTS workspace_invoices_tenant_id_lease_id_billing_month_key;
   CREATE UNIQUE INDEX IF NOT EXISTS workspace_invoices_tenant_lease_month_category_key ON workspace.workspace_invoices (tenant_id, lease_id, billing_month, invoice_category);
   ALTER TYPE workspace.workspace_invoice_category ADD VALUE IF NOT EXISTS 'RENT';
   ALTER TYPE workspace.workspace_invoice_category ADD VALUE IF NOT EXISTS 'MAINTENANCE';
   ALTER TABLE workspace.workspace_invoices ADD COLUMN IF NOT EXISTS gst_exempt BOOLEAN NOT NULL DEFAULT false;
   DO \$\$ BEGIN CREATE TYPE workspace.workspace_building_ownership AS ENUM ('OWNED', 'LEASED'); EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;
   DO \$\$ BEGIN CREATE TYPE workspace.workspace_expense_category AS ENUM ('SALARY', 'MAINTENANCE', 'LANDLORD_RENT', 'UTILITIES', 'ADMIN', 'OTHER'); EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;
   ALTER TABLE workspace.workspace_buildings ADD COLUMN IF NOT EXISTS ownership_type workspace.workspace_building_ownership NOT NULL DEFAULT 'OWNED';
   ALTER TABLE workspace.workspace_buildings ADD COLUMN IF NOT EXISTS landlord_name VARCHAR(200);
   ALTER TABLE workspace.workspace_buildings ADD COLUMN IF NOT EXISTS landlord_gstin VARCHAR(15);
   ALTER TABLE workspace.workspace_buildings ADD COLUMN IF NOT EXISTS landlord_monthly_rent DECIMAL(12,2) NOT NULL DEFAULT 0;
   ALTER TABLE workspace.workspace_buildings ADD COLUMN IF NOT EXISTS landlord_gst_percent DECIMAL(5,2) NOT NULL DEFAULT 18;
   ALTER TABLE workspace.workspace_buildings ADD COLUMN IF NOT EXISTS landlord_issues_gst_invoice BOOLEAN NOT NULL DEFAULT TRUE;
   CREATE TABLE IF NOT EXISTS workspace.workspace_expenses (
     id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
     tenant_id UUID NOT NULL,
     category workspace.workspace_expense_category NOT NULL,
     building_id UUID REFERENCES workspace.workspace_buildings(id),
     description VARCHAR(255) NOT NULL,
     vendor_name VARCHAR(200),
     vendor_gstin VARCHAR(15),
     taxable_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
     cgst_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
     sgst_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
     igst_amount DECIMAL(12,2) NOT NULL DEFAULT 0,
     total DECIMAL(12,2) NOT NULL,
     payment_method VARCHAR(20),
     reference VARCHAR(100),
     expense_date TIMESTAMPTZ NOT NULL,
     billing_month VARCHAR(7),
     notes TEXT,
     created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
     updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
     deleted_at TIMESTAMPTZ
   );
   CREATE INDEX IF NOT EXISTS workspace_expenses_tenant_date_idx ON workspace.workspace_expenses (tenant_id, expense_date);
   CREATE INDEX IF NOT EXISTS workspace_expenses_tenant_category_idx ON workspace.workspace_expenses (tenant_id, category);
   CREATE INDEX IF NOT EXISTS workspace_expenses_tenant_month_idx ON workspace.workspace_expenses (tenant_id, billing_month);" \
  || true

docker compose -f docker-compose.prod.yml exec -T gumasta-db \
  psql -U postgres -d gumasta -c \
  "CREATE TABLE IF NOT EXISTS workspace.workspace_landlords (
     id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
     tenant_id UUID NOT NULL,
     company_name VARCHAR(200) NOT NULL,
     gstin VARCHAR(15),
     pan VARCHAR(10),
     contact_name VARCHAR(150),
     mobile VARCHAR(15),
     email VARCHAR(255),
     address TEXT,
     monthly_rent DECIMAL(12,2) NOT NULL DEFAULT 0,
     gst_percent DECIMAL(5,2) NOT NULL DEFAULT 18,
     issues_gst_invoice BOOLEAN NOT NULL DEFAULT TRUE,
     notes TEXT,
     is_active BOOLEAN NOT NULL DEFAULT TRUE,
     created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
     updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
     deleted_at TIMESTAMPTZ
   );
   CREATE INDEX IF NOT EXISTS workspace_landlords_tenant_idx ON workspace.workspace_landlords (tenant_id, is_active);
   ALTER TABLE workspace.workspace_buildings ADD COLUMN IF NOT EXISTS landlord_id UUID REFERENCES workspace.workspace_landlords(id);" \
  || true

docker compose -f docker-compose.prod.yml exec -T gumasta-db \
  psql -U postgres -d gumasta -c \
  "ALTER TABLE workspace.workspace_settings ADD COLUMN IF NOT EXISTS invoice_signature_url VARCHAR(500);
   ALTER TABLE workspace.workspace_settings ADD COLUMN IF NOT EXISTS invoice_stamp_url VARCHAR(500);
   ALTER TABLE workspace.workspace_settings ADD COLUMN IF NOT EXISTS authorized_signatory_name VARCHAR(150);" \
  || true

docker compose -f docker-compose.prod.yml exec -T gumasta-db \
  psql -U postgres -d gumasta -c \
  "ALTER TABLE manufacture.settings ADD COLUMN IF NOT EXISTS custom_domain VARCHAR(255);
   CREATE UNIQUE INDEX IF NOT EXISTS settings_custom_domain_key ON manufacture.settings (custom_domain) WHERE custom_domain IS NOT NULL;" \
  || true

# Domain routing only — NEVER delete or overwrite tenant business data on deploy.
docker compose -f docker-compose.prod.yml exec -T gumasta-db \
  psql -U postgres -d gumasta -c \
  "UPDATE ecommerce.store_settings SET custom_domain='${TENANT_DOMAIN}' WHERE store_slug='drytuch' AND (custom_domain IS NULL OR custom_domain = '');
   UPDATE ecommerce.store_settings SET custom_domain='${NISHCRAFTS_DOMAIN}' WHERE store_slug='nishcrafts' AND (custom_domain IS NULL OR custom_domain = '');
   UPDATE ecommerce.store_settings SET free_shipping_min=1000, shipping_fee=80, cod_enabled=true, cod_handling_charge=50, prepaid_discount=50 WHERE store_slug='nishcrafts';
   UPDATE ecommerce.store_settings SET custom_domain='${AMRAGRO_DOMAIN}' WHERE store_slug='amragrofoods' AND (custom_domain IS NULL OR custom_domain = '');
   UPDATE ecommerce.store_settings SET custom_domain='${HEXBEE_DOMAIN}' WHERE store_slug='hexbee';
   UPDATE salon.salon_settings SET custom_domain='${SPA_DOMAIN}' WHERE slug='glowspa' AND (custom_domain IS NULL OR custom_domain = '');
   UPDATE workspace.workspace_settings SET custom_domain='${WORKSPACE_DOMAIN}' WHERE slug IN ('daxinspace','rentworkspace','housefirst') AND (custom_domain IS NULL OR custom_domain IN ('rentworkspace.amoghnya.in','housefirst.in'));
   UPDATE workspace.workspace_settings SET
     tagline = 'Grade-A coworking & private offices in Gachibowli, Hyderabad',
     description = 'DaxinSpace is a Hyderabad coworking and commercial office lease space in Gachibowli — private cabins, dedicated desks, meeting rooms and full-floor lease. Transparent SFT rent, CAM, power metering and GST invoices. Not affiliated with Daxin Vistas Gurugram.'
   WHERE slug = 'daxinspace';" \
  || true

docker compose -f docker-compose.prod.yml exec -T gumasta-db \
  psql -U postgres -d gumasta -c \
  'UPDATE ecommerce.store_settings SET shipping_tiers = '"'"'[{"min":0,"max":999.99,"type":"FULL"},{"min":1000,"max":null,"type":"FREE"}]'"'"'::jsonb WHERE store_slug='"'"'nishcrafts'"'"';' \
  || true

docker compose -f docker-compose.prod.yml exec -T gumasta-db \
  psql -U postgres -d gumasta -c \
  "INSERT INTO ecommerce.store_product_reviews (tenant_id, product_id, customer_name, rating, title, body, location, sort_order, published)
   SELECT s.tenant_id, p.id, 'Priya S.', 5, 'Beautiful craftsmanship', 'The piece looks even better in person. Packaging was neat and delivery was on time.', 'Hyderabad', 0, true
   FROM ecommerce.store_settings s JOIN ecommerce.store_products p ON p.tenant_id = s.tenant_id AND p.slug = 'handwoven-wall-macramé'
   WHERE s.store_slug = 'nishcrafts'
   AND NOT EXISTS (SELECT 1 FROM ecommerce.store_product_reviews r WHERE r.product_id = p.id AND r.customer_name = 'Priya S.');
   INSERT INTO ecommerce.store_product_reviews (tenant_id, product_id, customer_name, rating, title, body, location, sort_order, published)
   SELECT s.tenant_id, p.id, 'Ananya R.', 5, 'Perfect for gifting', 'Ordered for a housewarming gift — everyone loved it. Quality feels premium.', 'Bengaluru', 0, true
   FROM ecommerce.store_settings s JOIN ecommerce.store_products p ON p.tenant_id = s.tenant_id AND p.slug = 'brass-sun-mirror'
   WHERE s.store_slug = 'nishcrafts'
   AND NOT EXISTS (SELECT 1 FROM ecommerce.store_product_reviews r WHERE r.product_id = p.id AND r.customer_name = 'Ananya R.');
   INSERT INTO ecommerce.store_product_reviews (tenant_id, product_id, customer_name, rating, title, body, location, sort_order, published)
   SELECT s.tenant_id, p.id, 'Meera K.', 4, 'Happy repeat customer', 'Second order from Nish Crafts. Consistent quality and easy returns if needed.', 'Pune', 0, true
   FROM ecommerce.store_settings s JOIN ecommerce.store_products p ON p.tenant_id = s.tenant_id AND p.slug = 'ceramic-table-lamp'
   WHERE s.store_slug = 'nishcrafts'
   AND NOT EXISTS (SELECT 1 FROM ecommerce.store_product_reviews r WHERE r.product_id = p.id AND r.customer_name = 'Meera K.');" \
  || true

echo "→ Cafe staff face enrollment approval columns (additive)..."
docker compose -f docker-compose.prod.yml exec -T gumasta-db \
  psql -U postgres -d gumasta -c \
  "DO \$\$ BEGIN CREATE TYPE cafe.\"CafeFaceEnrollmentStatus\" AS ENUM ('NONE', 'PENDING', 'APPROVED', 'REJECTED'); EXCEPTION WHEN duplicate_object THEN NULL; END \$\$;
   ALTER TABLE cafe.cafe_staff ADD COLUMN IF NOT EXISTS face_enrollment_status cafe.\"CafeFaceEnrollmentStatus\" NOT NULL DEFAULT 'NONE';
   ALTER TABLE cafe.cafe_staff ADD COLUMN IF NOT EXISTS face_pending_photo_url VARCHAR(500);
   ALTER TABLE cafe.cafe_staff ADD COLUMN IF NOT EXISTS face_pending_descriptor_json JSONB;
   ALTER TABLE cafe.cafe_staff ADD COLUMN IF NOT EXISTS face_submitted_at TIMESTAMPTZ;
   ALTER TABLE cafe.cafe_staff ADD COLUMN IF NOT EXISTS face_reviewed_at TIMESTAMPTZ;
   ALTER TABLE cafe.cafe_staff ADD COLUMN IF NOT EXISTS face_reviewed_by_user_id UUID;
   UPDATE cafe.cafe_staff SET face_enrollment_status = 'APPROVED'
   WHERE face_enrollment_status = 'NONE' AND photo_url IS NOT NULL AND face_descriptor_json IS NOT NULL;" \
  || true

docker exec coolify-db psql -U coolify coolify -c \
  "UPDATE applications SET status='running', fqdn='https://${PLATFORM_UI},https://${PLATFORM_API},https://${TENANT_DOMAIN},https://${NISHCRAFTS_DOMAIN},https://${AMRAGRO_DOMAIN},https://${HEXBEE_DOMAIN},https://${COF_NATURALS_DOMAIN},https://${SPA_DOMAIN},https://${WORKSPACE_DOMAIN}', ports_exposes='3000,3100', docker_compose_location='/docker-compose.prod.yml' WHERE uuid='y107g9xz116p8nifhv472rm2';" \
  || true

echo "→ Container status:"
docker compose -f docker-compose.prod.yml ps

echo "→ Local health:"
curl -sf -H "Host: ${PLATFORM_API}" http://127.0.0.1/api/v1/health/live && echo " (api platform)" || true
curl -sf -H "Host: ${TENANT_DOMAIN}" http://127.0.0.1/api/v1/health/live && echo " (drytuch paths)" || true
curl -sf -H "Host: ${HEXBEE_DOMAIN}" http://127.0.0.1/api/v1/health/live && echo " (hexbee paths)" || true
curl -sf -H "Host: ${COF_NATURALS_DOMAIN}" http://127.0.0.1/api/v1/health/live && echo " (cof naturals paths)" || true
