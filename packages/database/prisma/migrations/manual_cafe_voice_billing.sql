-- Cafe / hotel voice billing draft sessions, aliases, idempotent command receipts
CREATE SCHEMA IF NOT EXISTS cafe;

DO $$ BEGIN
  CREATE TYPE cafe."CafeVoiceCartSessionStatus" AS ENUM ('ACTIVE', 'CLEARED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE cafe."CafeMenuItemAliasSource" AS ENUM ('AI_GENERATED', 'MERCHANT_ADDED', 'SYSTEM_LEARNED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE cafe."CafeMenuItemAliasStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS cafe.cafe_menu_item_aliases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  menu_item_id UUID NOT NULL REFERENCES cafe.cafe_menu_items(id) ON DELETE CASCADE,
  alias VARCHAR(150) NOT NULL,
  normalized_alias VARCHAR(150) NOT NULL,
  language VARCHAR(10) NOT NULL DEFAULT 'te-en',
  source cafe."CafeMenuItemAliasSource" NOT NULL DEFAULT 'MERCHANT_ADDED',
  usage_count INT NOT NULL DEFAULT 0,
  status cafe."CafeMenuItemAliasStatus" NOT NULL DEFAULT 'APPROVED',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (menu_item_id, alias)
);

CREATE INDEX IF NOT EXISTS cafe_menu_item_aliases_tenant_normalized_idx
  ON cafe.cafe_menu_item_aliases (tenant_id, normalized_alias);
CREATE INDEX IF NOT EXISTS cafe_menu_item_aliases_tenant_status_idx
  ON cafe.cafe_menu_item_aliases (tenant_id, status);

CREATE TABLE IF NOT EXISTS cafe.cafe_voice_cart_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  user_id UUID NOT NULL,
  status cafe."CafeVoiceCartSessionStatus" NOT NULL DEFAULT 'ACTIVE',
  version INT NOT NULL DEFAULT 0,
  last_command_id VARCHAR(64),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS cafe_voice_cart_sessions_tenant_user_status_idx
  ON cafe.cafe_voice_cart_sessions (tenant_id, user_id, status);
CREATE INDEX IF NOT EXISTS cafe_voice_cart_sessions_tenant_status_idx
  ON cafe.cafe_voice_cart_sessions (tenant_id, status);

CREATE TABLE IF NOT EXISTS cafe.cafe_voice_cart_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id UUID NOT NULL REFERENCES cafe.cafe_voice_cart_sessions(id) ON DELETE CASCADE,
  menu_item_id UUID NOT NULL REFERENCES cafe.cafe_menu_items(id),
  item_name VARCHAR(150) NOT NULL,
  quantity NUMERIC(8, 2) NOT NULL,
  unit_price NUMERIC(12, 2) NOT NULL,
  gst_percent NUMERIC(5, 2) NOT NULL,
  line_subtotal NUMERIC(12, 2) NOT NULL,
  tax_amount NUMERIC(12, 2) NOT NULL,
  line_total NUMERIC(12, 2) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (session_id, menu_item_id)
);

CREATE INDEX IF NOT EXISTS cafe_voice_cart_lines_session_idx
  ON cafe.cafe_voice_cart_lines (session_id);

CREATE TABLE IF NOT EXISTS cafe.cafe_voice_command_receipts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  session_id UUID NOT NULL REFERENCES cafe.cafe_voice_cart_sessions(id) ON DELETE CASCADE,
  command_id VARCHAR(64) NOT NULL,
  action VARCHAR(40) NOT NULL,
  response_json JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (session_id, command_id)
);

CREATE INDEX IF NOT EXISTS cafe_voice_command_receipts_tenant_created_idx
  ON cafe.cafe_voice_command_receipts (tenant_id, created_at);
