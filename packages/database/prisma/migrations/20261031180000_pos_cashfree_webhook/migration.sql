-- POS Cashfree webhook idempotency + payment-link collect sessions (additive only).
-- Review before production: backup DB, then `prisma migrate deploy`.

CREATE TYPE "manufacture"."ManufacturePosCashfreeCollectStatus" AS ENUM (
  'PENDING',
  'PAID',
  'FAILED',
  'AMOUNT_MISMATCH',
  'EXPIRED',
  'CANCELLED'
);

CREATE TABLE "manufacture"."cashfree_webhook_events" (
    "id" UUID NOT NULL,
    "event_key" VARCHAR(200) NOT NULL,
    "event_type" VARCHAR(80) NOT NULL,
    "payload" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "cashfree_webhook_events_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "cashfree_webhook_events_event_key_key" ON "manufacture"."cashfree_webhook_events"("event_key");
CREATE INDEX "cashfree_webhook_events_created_at_idx" ON "manufacture"."cashfree_webhook_events"("created_at");

CREATE TABLE "manufacture"."pos_cashfree_collects" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "supply_bill_id" UUID NOT NULL,
    "link_id" VARCHAR(120),
    "order_id" VARCHAR(120),
    "expected_amount" DECIMAL(14,2) NOT NULL,
    "status" "manufacture"."ManufacturePosCashfreeCollectStatus" NOT NULL DEFAULT 'PENDING',
    "cf_payment_id" VARCHAR(80),
    "bank_reference" VARCHAR(80),
    "amount_paid" DECIMAL(14,2),
    "last_error" TEXT,
    "audit_payload" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pos_cashfree_collects_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "pos_cashfree_collects_supply_bill_id_key" ON "manufacture"."pos_cashfree_collects"("supply_bill_id");
CREATE UNIQUE INDEX "pos_cashfree_collects_link_id_key" ON "manufacture"."pos_cashfree_collects"("link_id");
CREATE INDEX "pos_cashfree_collects_tenant_id_status_idx" ON "manufacture"."pos_cashfree_collects"("tenant_id", "status");
CREATE INDEX "pos_cashfree_collects_tenant_id_link_id_idx" ON "manufacture"."pos_cashfree_collects"("tenant_id", "link_id");
CREATE INDEX "pos_cashfree_collects_tenant_id_order_id_idx" ON "manufacture"."pos_cashfree_collects"("tenant_id", "order_id");

ALTER TABLE "manufacture"."pos_cashfree_collects" ADD CONSTRAINT "pos_cashfree_collects_supply_bill_id_fkey" FOREIGN KEY ("supply_bill_id") REFERENCES "manufacture"."supply_bills"("id") ON DELETE CASCADE ON UPDATE CASCADE;
