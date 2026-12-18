-- Retail branch sale returns / exchanges + refund approval workflow

DO $$ BEGIN
  CREATE TYPE manufacture.retail_sale_return_status AS ENUM ('PENDING_REFUND', 'REFUNDED', 'REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE manufacture.retail_sale_return_type AS ENUM ('RETURN', 'EXCHANGE');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS manufacture.retail_sale_returns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  return_no varchar(50) NOT NULL,
  supply_bill_id uuid NOT NULL REFERENCES manufacture.supply_bills(id) ON DELETE RESTRICT,
  retail_branch_id uuid NOT NULL,
  warehouse_id uuid NOT NULL,
  return_type manufacture.retail_sale_return_type NOT NULL DEFAULT 'RETURN',
  status manufacture.retail_sale_return_status NOT NULL DEFAULT 'PENDING_REFUND',
  refund_subtotal numeric(14,2) NOT NULL,
  refund_tax numeric(14,2) NOT NULL DEFAULT 0,
  refund_total numeric(14,2) NOT NULL,
  reason text,
  notes text,
  refund_mode varchar(20),
  refund_ref varchar(100),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  refunded_by uuid,
  refunded_at timestamptz,
  rejected_by uuid,
  rejected_at timestamptz,
  rejection_reason text,
  UNIQUE (tenant_id, return_no)
);

CREATE INDEX IF NOT EXISTS retail_sale_returns_tenant_status
  ON manufacture.retail_sale_returns (tenant_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS retail_sale_returns_bill
  ON manufacture.retail_sale_returns (tenant_id, supply_bill_id);

CREATE TABLE IF NOT EXISTS manufacture.retail_sale_return_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  return_id uuid NOT NULL REFERENCES manufacture.retail_sale_returns(id) ON DELETE CASCADE,
  supply_bill_line_id uuid NOT NULL REFERENCES manufacture.supply_bill_lines(id) ON DELETE RESTRICT,
  tenant_product_variant_id uuid NOT NULL,
  product_name varchar(255) NOT NULL,
  quantity_returned numeric(14,4) NOT NULL,
  refund_amount numeric(14,2) NOT NULL
);

CREATE INDEX IF NOT EXISTS retail_sale_return_lines_return
  ON manufacture.retail_sale_return_lines (return_id);

INSERT INTO identity.permissions (id, code, description, module, created_at, updated_at)
SELECT gen_random_uuid(), 'manufacture.branch.sales.return', 'Create retail sale returns / exchanges at branch', 'manufacture', now(), now()
WHERE NOT EXISTS (SELECT 1 FROM identity.permissions WHERE code = 'manufacture.branch.sales.return');

INSERT INTO identity.permissions (id, code, description, module, created_at, updated_at)
SELECT gen_random_uuid(), 'manufacture.sales.refund.approve', 'Approve customer refunds for retail returns', 'manufacture', now(), now()
WHERE NOT EXISTS (SELECT 1 FROM identity.permissions WHERE code = 'manufacture.sales.refund.approve');

-- Branch manager role
INSERT INTO identity.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM identity.roles r
CROSS JOIN identity.permissions p
WHERE r.code = 'MANUFACTURE_BRANCH_MANAGER'
  AND p.code = 'manufacture.branch.sales.return'
  AND NOT EXISTS (
    SELECT 1 FROM identity.role_permissions rp WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );

-- Tenant admin / owner typically has manufacture.manage; grant refund approve to TENANT_ADMIN if role exists
INSERT INTO identity.role_permissions (role_id, permission_id)
SELECT r.id, p.id
FROM identity.roles r
CROSS JOIN identity.permissions p
WHERE r.code IN ('TENANT_ADMIN', 'MANUFACTURE_ADMIN')
  AND p.code = 'manufacture.sales.refund.approve'
  AND NOT EXISTS (
    SELECT 1 FROM identity.role_permissions rp WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );
