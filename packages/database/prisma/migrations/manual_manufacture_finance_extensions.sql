-- Manufacturing finance: interest, schemes, credit notes, free qty lines
-- Run: psql "$DATABASE_URL" -f packages/database/prisma/migrations/manual_manufacture_finance_extensions.sql

ALTER TYPE manufacture."ManufactureLedgerEntryType" ADD VALUE IF NOT EXISTS 'INTEREST_CHARGE';
ALTER TYPE manufacture."ManufactureLedgerEntryType" ADD VALUE IF NOT EXISTS 'INTEREST_WAIVED';
ALTER TYPE manufacture."ManufactureLedgerEntryType" ADD VALUE IF NOT EXISTS 'CREDIT_NOTE_ISSUED';
ALTER TYPE manufacture."ManufactureLedgerEntryType" ADD VALUE IF NOT EXISTS 'CREDIT_NOTE_APPLIED';
ALTER TYPE manufacture."ManufactureLedgerEntryType" ADD VALUE IF NOT EXISTS 'SCHEME_REWARD';

ALTER TABLE manufacture.settings
  ADD COLUMN IF NOT EXISTS finance_config jsonb NOT NULL DEFAULT '{}'::jsonb;

ALTER TABLE manufacture.supply_bill_lines
  ADD COLUMN IF NOT EXISTS free_qty numeric(14,4) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS is_free boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS scheme_id uuid;

CREATE TABLE IF NOT EXISTS manufacture.interest_slabs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  name varchar(80) NOT NULL,
  annual_rate numeric(6,2) NOT NULL DEFAULT 18,
  grace_days_after_due int NOT NULL DEFAULT 0,
  is_default boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS interest_slabs_tenant ON manufacture.interest_slabs(tenant_id);

DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureSchemeType" AS ENUM ('BUY_X_GET_Y', 'VALUE_TARGET', 'QTY_TARGET');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureCreditNoteStatus" AS ENUM ('OPEN', 'PARTIALLY_USED', 'FULLY_USED', 'EXPIRED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS manufacture.sales_schemes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  name varchar(120) NOT NULL,
  scheme_type manufacture."ManufactureSchemeType" NOT NULL,
  partner_kinds varchar(80)[] NOT NULL DEFAULT '{}',
  window_days int NOT NULL DEFAULT 30,
  target_value numeric(14,2),
  target_qty_kg numeric(14,4),
  buy_qty numeric(14,4),
  free_qty numeric(14,4),
  reward_amount numeric(14,2),
  variant_id uuid,
  valid_from date,
  valid_to date,
  is_active boolean NOT NULL DEFAULT true,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS sales_schemes_tenant ON manufacture.sales_schemes(tenant_id, is_active);

CREATE TABLE IF NOT EXISTS manufacture.scheme_progress (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  scheme_id uuid NOT NULL REFERENCES manufacture.sales_schemes(id) ON DELETE CASCADE,
  partner_id uuid NOT NULL,
  period_start date NOT NULL,
  period_end date NOT NULL,
  achieved_value numeric(14,2) NOT NULL DEFAULT 0,
  achieved_qty_kg numeric(14,4) NOT NULL DEFAULT 0,
  status varchar(20) NOT NULL DEFAULT 'IN_PROGRESS',
  credit_note_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, scheme_id, partner_id, period_start)
);
CREATE INDEX IF NOT EXISTS scheme_progress_partner ON manufacture.scheme_progress(tenant_id, partner_id);

CREATE TABLE IF NOT EXISTS manufacture.credit_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  cn_no varchar(50) NOT NULL,
  partner_id uuid NOT NULL,
  scheme_id uuid REFERENCES manufacture.sales_schemes(id),
  scheme_progress_id uuid REFERENCES manufacture.scheme_progress(id),
  amount numeric(14,2) NOT NULL,
  balance_remaining numeric(14,2) NOT NULL,
  status manufacture."ManufactureCreditNoteStatus" NOT NULL DEFAULT 'OPEN',
  valid_until date,
  gst_breakup jsonb NOT NULL DEFAULT '{}'::jsonb,
  notes text,
  issued_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid,
  UNIQUE (tenant_id, cn_no)
);
CREATE INDEX IF NOT EXISTS credit_notes_partner ON manufacture.credit_notes(tenant_id, partner_id, status);

CREATE TABLE IF NOT EXISTS manufacture.credit_note_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  credit_note_id uuid NOT NULL REFERENCES manufacture.credit_notes(id) ON DELETE CASCADE,
  supply_bill_id uuid NOT NULL REFERENCES manufacture.supply_bills(id),
  amount numeric(14,2) NOT NULL,
  applied_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid
);
CREATE INDEX IF NOT EXISTS cn_apps_bill ON manufacture.credit_note_applications(tenant_id, supply_bill_id);
