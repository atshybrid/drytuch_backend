-- Cafe / Office Canteen — Phase 1 (token billing, KOT, passes, TV)
-- Run: psql $DATABASE_URL -f packages/database/prisma/migrations/manual_cafe_phase1.sql

CREATE SCHEMA IF NOT EXISTS cafe;

DO $$ BEGIN CREATE TYPE cafe."CafeBillingMode" AS ENUM ('TOKEN', 'TABLE', 'BOTH'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE cafe."CafeOrderType" AS ENUM ('TOKEN', 'TABLE', 'DELIVERY', 'PASS', 'CREDIT'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE cafe."CafeOrderStatus" AS ENUM ('OPEN', 'KOT_SENT', 'PREPARING', 'READY', 'BILLED', 'CANCELLED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE cafe."CafeKotStatus" AS ENUM ('PENDING', 'PRINTED', 'PREPARING', 'READY', 'SERVED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE cafe."CafePassPlanType" AS ENUM ('LUNCH_ONLY', 'BREAKFAST_LUNCH', 'FULL_DAY'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE cafe."CafePassRuleMode" AS ENUM ('ONE_PER_CATEGORY', 'PICK_ANY_ITEMS'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE cafe."CafePaymentMethod" AS ENUM ('CASH', 'UPI', 'CARD', 'CREDIT', 'PASS', 'MIXED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN CREATE TYPE cafe."CafeStockMovementType" AS ENUM ('PURCHASE', 'CONSUMPTION', 'ADJUSTMENT', 'OPENING'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS cafe.cafe_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL UNIQUE,
  cafe_name VARCHAR(255) NOT NULL,
  slug VARCHAR(100) NOT NULL UNIQUE,
  custom_domain VARCHAR(255) UNIQUE,
  tagline VARCHAR(255),
  phone VARCHAR(20),
  email VARCHAR(255),
  address TEXT,
  gstin VARCHAR(15),
  logo_url VARCHAR(500),
  primary_color VARCHAR(20),
  accent_color VARCHAR(20),
  billing_mode cafe."CafeBillingMode" NOT NULL DEFAULT 'TOKEN',
  token_prefix VARCHAR(5) NOT NULL DEFAULT 'T',
  token_reset_daily BOOLEAN NOT NULL DEFAULT TRUE,
  use_tables BOOLEAN NOT NULL DEFAULT FALSE,
  auto_kot_on_order BOOLEAN NOT NULL DEFAULT TRUE,
  auto_print_kot BOOLEAN NOT NULL DEFAULT FALSE,
  auto_bill_on_settle BOOLEAN NOT NULL DEFAULT TRUE,
  auto_print_bill BOOLEAN NOT NULL DEFAULT FALSE,
  auto_cut_bill BOOLEAN NOT NULL DEFAULT FALSE,
  kot_printer_url VARCHAR(500),
  bill_printer_url VARCHAR(500),
  delivery_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  pass_otp_required BOOLEAN NOT NULL DEFAULT TRUE,
  open_time VARCHAR(10),
  close_time VARCHAR(10),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS cafe_settings_slug_idx ON cafe.cafe_settings (slug);

-- Remaining tables: run `pnpm db:push` after prisma generate, or extend this file as needed.
