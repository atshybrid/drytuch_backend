CREATE TYPE "manufacture"."ManufactureRetailCounterSessionStatus" AS ENUM (
  'OPEN',
  'CLOSED_PENDING',
  'APPROVED',
  'REJECTED'
);

CREATE TABLE "manufacture"."retail_branch_counter_sessions" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "retail_branch_id" UUID NOT NULL,
  "business_date" DATE NOT NULL,
  "operator_user_id" UUID NOT NULL,
  "status" "manufacture"."ManufactureRetailCounterSessionStatus" NOT NULL DEFAULT 'OPEN',
  "opening_cash" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "opened_at" TIMESTAMP(3),
  "opened_by" UUID,
  "closed_at" TIMESTAMP(3),
  "closed_by" UUID,
  "expected_cash" DECIMAL(14,2),
  "actual_cash" DECIMAL(14,2),
  "cash_variance" DECIMAL(14,2),
  "settlement_notes" TEXT,
  "approved_by" UUID,
  "approved_at" TIMESTAMP(3),
  "rejection_reason" TEXT,
  "notes" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "retail_branch_counter_sessions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "retail_branch_counter_sessions_retail_branch_id_fkey"
    FOREIGN KEY ("retail_branch_id") REFERENCES "manufacture"."retail_branches"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "retail_branch_counter_sessions_tenant_branch_date_operator_key"
  ON "manufacture"."retail_branch_counter_sessions"("tenant_id", "retail_branch_id", "business_date", "operator_user_id");

CREATE INDEX "retail_branch_counter_sessions_tenant_branch_operator_status_idx"
  ON "manufacture"."retail_branch_counter_sessions"("tenant_id", "retail_branch_id", "operator_user_id", "status");
