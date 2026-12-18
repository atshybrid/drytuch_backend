CREATE TYPE "cafe"."CafeCashHandoverStatus" AS ENUM ('SUBMITTED', 'APPROVED', 'REJECTED');
CREATE TYPE "cafe"."CafeBankDepositStatus" AS ENUM ('SUBMITTED', 'APPROVED', 'VERIFIED', 'REJECTED');
CREATE TYPE "cafe"."CafeExpenseStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'REJECTED');

CREATE TABLE "cafe"."cafe_cash_sessions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "business_date" DATE NOT NULL,
  "opening_cash" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "notes" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "cafe_cash_sessions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "cafe_cash_sessions_tenant_id_business_date_key" ON "cafe"."cafe_cash_sessions"("tenant_id", "business_date");

CREATE TABLE "cafe"."cafe_cash_handovers" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "session_id" UUID,
  "business_date" DATE NOT NULL,
  "status" "cafe"."CafeCashHandoverStatus" NOT NULL DEFAULT 'SUBMITTED',
  "opening_cash" DECIMAL(14,2) NOT NULL,
  "cash_sales" DECIMAL(14,2) NOT NULL,
  "cash_expenses" DECIMAL(14,2) NOT NULL,
  "other_outflows" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "expected_cash" DECIMAL(14,2) NOT NULL,
  "actual_cash" DECIMAL(14,2) NOT NULL,
  "difference" DECIMAL(14,2) NOT NULL,
  "explanation" TEXT,
  "submitted_by" UUID,
  "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewed_by" UUID,
  "reviewed_at" TIMESTAMP(3),
  "rejection_reason" TEXT,
  "idempotency_key" VARCHAR(64),
  CONSTRAINT "cafe_cash_handovers_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "cafe_cash_handovers_tenant_id_idempotency_key_key" ON "cafe"."cafe_cash_handovers"("tenant_id", "idempotency_key");
CREATE INDEX "cafe_cash_handovers_tenant_id_business_date_idx" ON "cafe"."cafe_cash_handovers"("tenant_id", "business_date");
CREATE INDEX "cafe_cash_handovers_tenant_id_status_idx" ON "cafe"."cafe_cash_handovers"("tenant_id", "status");
ALTER TABLE "cafe"."cafe_cash_handovers" ADD CONSTRAINT "cafe_cash_handovers_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "cafe"."cafe_cash_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "cafe"."cafe_bank_deposits" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "amount" DECIMAL(14,2) NOT NULL,
  "bank_name" VARCHAR(120) NOT NULL,
  "deposit_date" DATE NOT NULL,
  "reference_no" VARCHAR(80),
  "slip_url" VARCHAR(500),
  "notes" TEXT,
  "status" "cafe"."CafeBankDepositStatus" NOT NULL DEFAULT 'SUBMITTED',
  "submitted_by" UUID,
  "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewed_by" UUID,
  "reviewed_at" TIMESTAMP(3),
  "verified_at" TIMESTAMP(3),
  "rejection_reason" TEXT,
  "idempotency_key" VARCHAR(64),
  CONSTRAINT "cafe_bank_deposits_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "cafe_bank_deposits_tenant_id_idempotency_key_key" ON "cafe"."cafe_bank_deposits"("tenant_id", "idempotency_key");
CREATE INDEX "cafe_bank_deposits_tenant_id_status_idx" ON "cafe"."cafe_bank_deposits"("tenant_id", "status");

CREATE TABLE "cafe"."cafe_expenses" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "category" VARCHAR(80) NOT NULL,
  "amount" DECIMAL(14,2) NOT NULL,
  "payment_method" VARCHAR(30) NOT NULL,
  "expense_date" DATE NOT NULL,
  "vendor" VARCHAR(150),
  "notes" TEXT,
  "receipt_url" VARCHAR(500),
  "status" "cafe"."CafeExpenseStatus" NOT NULL DEFAULT 'DRAFT',
  "submitted_by" UUID,
  "submitted_at" TIMESTAMP(3),
  "reviewed_by" UUID,
  "reviewed_at" TIMESTAMP(3),
  "rejection_reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "cafe_expenses_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "cafe_expenses_tenant_id_expense_date_idx" ON "cafe"."cafe_expenses"("tenant_id", "expense_date");
CREATE INDEX "cafe_expenses_tenant_id_status_idx" ON "cafe"."cafe_expenses"("tenant_id", "status");
