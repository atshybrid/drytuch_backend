-- CreateTable
CREATE TABLE "manufacture"."retail_discount_codes" (
    "id" UUID NOT NULL,
    "tenant_id" UUID NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "discount_percent" DECIMAL(5,2) NOT NULL,
    "customer_partner_id" UUID,
    "customer_mobile" VARCHAR(15),
    "customer_name" VARCHAR(255),
    "retail_branch_id" UUID,
    "created_by_user_id" UUID,
    "used_at" TIMESTAMP(3),
    "used_bill_id" UUID,
    "used_branch_id" UUID,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "retail_discount_codes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "retail_discount_codes_tenant_id_code_key" ON "manufacture"."retail_discount_codes"("tenant_id", "code");
CREATE INDEX "retail_discount_codes_tenant_id_customer_partner_id_idx" ON "manufacture"."retail_discount_codes"("tenant_id", "customer_partner_id");
CREATE INDEX "retail_discount_codes_tenant_id_customer_mobile_idx" ON "manufacture"."retail_discount_codes"("tenant_id", "customer_mobile");
CREATE INDEX "retail_discount_codes_tenant_id_used_at_idx" ON "manufacture"."retail_discount_codes"("tenant_id", "used_at");

ALTER TABLE "manufacture"."retail_discount_codes" ADD CONSTRAINT "retail_discount_codes_retail_branch_id_fkey" FOREIGN KEY ("retail_branch_id") REFERENCES "manufacture"."retail_branches"("id") ON DELETE SET NULL ON UPDATE CASCADE;
