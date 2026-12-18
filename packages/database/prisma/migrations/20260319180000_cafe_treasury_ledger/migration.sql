CREATE TYPE "cafe"."CafeTreasuryAccount" AS ENUM ('COUNTER', 'CASH', 'BANK');
CREATE TYPE "cafe"."CafeTreasuryEntryType" AS ENUM (
  'FLOAT_TO_COUNTER',
  'COUNTER_HANDOVER_TO_CASH',
  'CASH_TO_BANK',
  'PURCHASE_CASH',
  'EXPENSE_CASH',
  'CASH_SALE_COUNTER',
  'ADJUSTMENT'
);
CREATE TYPE "cafe"."CafePurchasePaymentStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

CREATE TABLE "cafe"."cafe_treasury_ledger_entries" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "account" "cafe"."CafeTreasuryAccount" NOT NULL,
  "amount" DECIMAL(14,2) NOT NULL,
  "entry_type" "cafe"."CafeTreasuryEntryType" NOT NULL,
  "ref_type" VARCHAR(40),
  "ref_id" UUID,
  "business_date" DATE NOT NULL,
  "notes" TEXT,
  "created_by" UUID,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "idempotency_key" VARCHAR(64),
  CONSTRAINT "cafe_treasury_ledger_entries_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "cafe_treasury_ledger_entries_tenant_id_idempotency_key_key"
  ON "cafe"."cafe_treasury_ledger_entries"("tenant_id", "idempotency_key");
CREATE INDEX "cafe_treasury_ledger_entries_tenant_id_account_idx"
  ON "cafe"."cafe_treasury_ledger_entries"("tenant_id", "account");
CREATE INDEX "cafe_treasury_ledger_entries_tenant_id_business_date_idx"
  ON "cafe"."cafe_treasury_ledger_entries"("tenant_id", "business_date");

DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'cafe' AND table_name = 'cafe_purchase_payments'
  ) THEN
    ALTER TABLE "cafe"."cafe_purchase_payments"
      ADD COLUMN IF NOT EXISTS "status" "cafe"."CafePurchasePaymentStatus" NOT NULL DEFAULT 'APPROVED',
      ADD COLUMN IF NOT EXISTS "submitted_by" UUID,
      ADD COLUMN IF NOT EXISTS "reviewed_by" UUID,
      ADD COLUMN IF NOT EXISTS "reviewed_at" TIMESTAMP(3),
      ADD COLUMN IF NOT EXISTS "rejection_reason" TEXT;
    UPDATE "cafe"."cafe_purchase_payments" SET "status" = 'APPROVED' WHERE "status" IS NULL;
  END IF;
END $$;

ALTER TABLE "cafe"."cafe_cash_handovers"
  ADD COLUMN IF NOT EXISTS "ledger_posted_at" TIMESTAMP(3);
