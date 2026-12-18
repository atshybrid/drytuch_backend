-- Cafe purchases, suppliers, receiving (tenant-scoped)

CREATE TYPE "cafe"."CafePurchaseOrderStatus" AS ENUM (
  'DRAFT',
  'SUBMITTED',
  'PENDING_APPROVAL',
  'APPROVED',
  'REJECTED',
  'ORDERED',
  'PARTIALLY_RECEIVED',
  'RECEIVED',
  'INVOICED',
  'PAYMENT_PENDING',
  'PAID',
  'COMPLETED',
  'CANCELLED'
);

CREATE TYPE "cafe"."CafePurchaseReceiptStatus" AS ENUM ('DRAFT', 'CONFIRMED');

ALTER TABLE "cafe"."cafe_stock_movements"
  ADD COLUMN IF NOT EXISTS "purchase_receipt_id" UUID;

CREATE TABLE "cafe"."cafe_suppliers" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "name" VARCHAR(200) NOT NULL,
  "gstin" VARCHAR(15),
  "phone" VARCHAR(20),
  "email" VARCHAR(255),
  "address" TEXT,
  "payment_terms" VARCHAR(100),
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  "deleted_at" TIMESTAMP(3),
  CONSTRAINT "cafe_suppliers_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "cafe_suppliers_tenant_id_is_active_idx" ON "cafe"."cafe_suppliers"("tenant_id", "is_active");

CREATE TABLE "cafe"."cafe_purchase_orders" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "po_no" VARCHAR(30) NOT NULL,
  "supplier_id" UUID,
  "supplier_name" VARCHAR(200),
  "status" "cafe"."CafePurchaseOrderStatus" NOT NULL DEFAULT 'DRAFT',
  "subtotal" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "tax_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "discount_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "total_amount" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "notes" TEXT,
  "submitted_at" TIMESTAMP(3),
  "approved_at" TIMESTAMP(3),
  "approved_by" UUID,
  "rejected_at" TIMESTAMP(3),
  "rejected_by" UUID,
  "rejection_reason" TEXT,
  "ordered_at" TIMESTAMP(3),
  "created_by" UUID,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "cafe_purchase_orders_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "cafe_purchase_orders_tenant_id_po_no_key" ON "cafe"."cafe_purchase_orders"("tenant_id", "po_no");
CREATE INDEX "cafe_purchase_orders_tenant_id_status_idx" ON "cafe"."cafe_purchase_orders"("tenant_id", "status");
CREATE INDEX "cafe_purchase_orders_supplier_id_idx" ON "cafe"."cafe_purchase_orders"("supplier_id");

ALTER TABLE "cafe"."cafe_purchase_orders"
  ADD CONSTRAINT "cafe_purchase_orders_supplier_id_fkey"
  FOREIGN KEY ("supplier_id") REFERENCES "cafe"."cafe_suppliers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "cafe"."cafe_purchase_order_lines" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "purchase_order_id" UUID NOT NULL,
  "material_id" UUID NOT NULL,
  "material_name" VARCHAR(150) NOT NULL,
  "unit" VARCHAR(20) NOT NULL,
  "quantity_ordered" DECIMAL(12,3) NOT NULL,
  "quantity_received" DECIMAL(12,3) NOT NULL DEFAULT 0,
  "rate" DECIMAL(12,2) NOT NULL,
  "gst_percent" DECIMAL(5,2) NOT NULL DEFAULT 0,
  "discount_amount" DECIMAL(12,2) NOT NULL DEFAULT 0,
  "line_subtotal" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "line_tax" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "line_total" DECIMAL(14,2) NOT NULL DEFAULT 0,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "cafe_purchase_order_lines_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "cafe_purchase_order_lines_purchase_order_id_idx" ON "cafe"."cafe_purchase_order_lines"("purchase_order_id");
CREATE INDEX "cafe_purchase_order_lines_material_id_idx" ON "cafe"."cafe_purchase_order_lines"("material_id");

ALTER TABLE "cafe"."cafe_purchase_order_lines"
  ADD CONSTRAINT "cafe_purchase_order_lines_purchase_order_id_fkey"
  FOREIGN KEY ("purchase_order_id") REFERENCES "cafe"."cafe_purchase_orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "cafe"."cafe_purchase_order_lines"
  ADD CONSTRAINT "cafe_purchase_order_lines_material_id_fkey"
  FOREIGN KEY ("material_id") REFERENCES "cafe"."cafe_raw_materials"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "cafe"."cafe_purchase_receipts" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "purchase_order_id" UUID NOT NULL,
  "receipt_no" VARCHAR(30) NOT NULL,
  "status" "cafe"."CafePurchaseReceiptStatus" NOT NULL DEFAULT 'DRAFT',
  "received_at" DATE NOT NULL,
  "invoice_ref" VARCHAR(100),
  "attachment_url" VARCHAR(500),
  "notes" TEXT,
  "idempotency_key" VARCHAR(64),
  "confirmed_at" TIMESTAMP(3),
  "confirmed_by" UUID,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "cafe_purchase_receipts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "cafe_purchase_receipts_tenant_id_receipt_no_key" ON "cafe"."cafe_purchase_receipts"("tenant_id", "receipt_no");
CREATE UNIQUE INDEX "cafe_purchase_receipts_tenant_id_idempotency_key_key" ON "cafe"."cafe_purchase_receipts"("tenant_id", "idempotency_key");
CREATE INDEX "cafe_purchase_receipts_purchase_order_id_idx" ON "cafe"."cafe_purchase_receipts"("purchase_order_id");

ALTER TABLE "cafe"."cafe_purchase_receipts"
  ADD CONSTRAINT "cafe_purchase_receipts_purchase_order_id_fkey"
  FOREIGN KEY ("purchase_order_id") REFERENCES "cafe"."cafe_purchase_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "cafe"."cafe_purchase_receipt_lines" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "receipt_id" UUID NOT NULL,
  "purchase_order_line_id" UUID NOT NULL,
  "material_id" UUID NOT NULL,
  "quantity_received" DECIMAL(12,3) NOT NULL,
  "quantity_damaged" DECIMAL(12,3) NOT NULL DEFAULT 0,
  "quantity_short" DECIMAL(12,3) NOT NULL DEFAULT 0,
  "unit_cost" DECIMAL(12,2) NOT NULL,
  CONSTRAINT "cafe_purchase_receipt_lines_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "cafe_purchase_receipt_lines_receipt_id_idx" ON "cafe"."cafe_purchase_receipt_lines"("receipt_id");

ALTER TABLE "cafe"."cafe_purchase_receipt_lines"
  ADD CONSTRAINT "cafe_purchase_receipt_lines_receipt_id_fkey"
  FOREIGN KEY ("receipt_id") REFERENCES "cafe"."cafe_purchase_receipts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "cafe"."cafe_purchase_receipt_lines"
  ADD CONSTRAINT "cafe_purchase_receipt_lines_purchase_order_line_id_fkey"
  FOREIGN KEY ("purchase_order_line_id") REFERENCES "cafe"."cafe_purchase_order_lines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "cafe"."cafe_purchase_invoices" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "purchase_order_id" UUID NOT NULL,
  "invoice_no" VARCHAR(50) NOT NULL,
  "amount" DECIMAL(14,2) NOT NULL,
  "invoice_date" DATE NOT NULL,
  "attachment_url" VARCHAR(500),
  "notes" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "cafe_purchase_invoices_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "cafe_purchase_invoices_purchase_order_id_idx" ON "cafe"."cafe_purchase_invoices"("purchase_order_id");

ALTER TABLE "cafe"."cafe_purchase_invoices"
  ADD CONSTRAINT "cafe_purchase_invoices_purchase_order_id_fkey"
  FOREIGN KEY ("purchase_order_id") REFERENCES "cafe"."cafe_purchase_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "cafe"."cafe_purchase_payments" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "tenant_id" UUID NOT NULL,
  "purchase_order_id" UUID NOT NULL,
  "amount" DECIMAL(14,2) NOT NULL,
  "paid_at" DATE NOT NULL,
  "reference" VARCHAR(100),
  "method" VARCHAR(30),
  "notes" TEXT,
  "idempotency_key" VARCHAR(64),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "cafe_purchase_payments_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "cafe_purchase_payments_tenant_id_idempotency_key_key" ON "cafe"."cafe_purchase_payments"("tenant_id", "idempotency_key");
CREATE INDEX "cafe_purchase_payments_purchase_order_id_idx" ON "cafe"."cafe_purchase_payments"("purchase_order_id");

ALTER TABLE "cafe"."cafe_purchase_payments"
  ADD CONSTRAINT "cafe_purchase_payments_purchase_order_id_fkey"
  FOREIGN KEY ("purchase_order_id") REFERENCES "cafe"."cafe_purchase_orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "cafe"."cafe_stock_movements"
  ADD CONSTRAINT "cafe_stock_movements_purchase_receipt_id_fkey"
  FOREIGN KEY ("purchase_receipt_id") REFERENCES "cafe"."cafe_purchase_receipts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "cafe_stock_movements_purchase_receipt_id_idx" ON "cafe"."cafe_stock_movements"("purchase_receipt_id");
