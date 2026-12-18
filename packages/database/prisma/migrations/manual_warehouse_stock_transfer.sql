-- Multi-state warehouse GST profile + stock transfer workflow + warehouse staff roles

-- Branch GST / legal entity link
ALTER TABLE identity.branches
  ADD COLUMN IF NOT EXISTS legal_entity_id UUID,
  ADD COLUMN IF NOT EXISTS state_code VARCHAR(5);

-- Warehouse GST profile (same-state vs multi-state transfers)
DO $$ BEGIN
  CREATE TYPE identity."WarehouseKind" AS ENUM ('FACTORY', 'DEPOT', 'BRANCH_STORE', 'TRANSIT');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE identity.warehouses
  ADD COLUMN IF NOT EXISTS legal_entity_id UUID,
  ADD COLUMN IF NOT EXISTS city VARCHAR(100),
  ADD COLUMN IF NOT EXISTS state VARCHAR(100),
  ADD COLUMN IF NOT EXISTS state_code VARCHAR(5),
  ADD COLUMN IF NOT EXISTS pincode VARCHAR(12),
  ADD COLUMN IF NOT EXISTS gstin VARCHAR(20),
  ADD COLUMN IF NOT EXISTS is_transit_hub BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE identity.warehouses
  ADD COLUMN IF NOT EXISTS warehouse_kind identity."WarehouseKind" NOT NULL DEFAULT 'FACTORY';

CREATE INDEX IF NOT EXISTS warehouses_tenant_gstin_idx ON identity.warehouses (tenant_id, gstin);
CREATE INDEX IF NOT EXISTS warehouses_legal_entity_idx ON identity.warehouses (legal_entity_id);

-- Stock transfer enums (PascalCase names match Prisma)
DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureStockTransferStatus" AS ENUM (
    'DRAFT', 'APPROVED', 'DISPATCHED', 'IN_TRANSIT', 'RECEIVED', 'CANCELLED'
  );
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureStockTransferDocType" AS ENUM ('DELIVERY_CHALLAN', 'STOCK_TRANSFER_INVOICE');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureWarehouseStaffRole" AS ENUM ('KEEPER', 'SUPERVISOR', 'RECEIVER', 'DISPATCHER');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS manufacture.stock_transfers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  transfer_no VARCHAR(50) NOT NULL,
  from_warehouse_id UUID NOT NULL,
  to_warehouse_id UUID NOT NULL,
  status manufacture."ManufactureStockTransferStatus" NOT NULL DEFAULT 'DRAFT',
  document_type manufacture."ManufactureStockTransferDocType",
  transfer_date DATE NOT NULL,
  dispatch_date DATE,
  received_date DATE,
  source_gstin VARCHAR(20),
  dest_gstin VARCHAR(20),
  source_state_code VARCHAR(5),
  dest_state_code VARCHAR(5),
  place_of_supply VARCHAR(80),
  is_inter_state BOOLEAN NOT NULL DEFAULT false,
  vehicle_no VARCHAR(30),
  transporter_name VARCHAR(120),
  lr_no VARCHAR(60),
  eway_bill_no VARCHAR(30),
  taxable_total DECIMAL(14,2) NOT NULL DEFAULT 0,
  cgst_total DECIMAL(14,2) NOT NULL DEFAULT 0,
  sgst_total DECIMAL(14,2) NOT NULL DEFAULT 0,
  igst_total DECIMAL(14,2) NOT NULL DEFAULT 0,
  grand_total DECIMAL(14,2) NOT NULL DEFAULT 0,
  notes TEXT,
  approved_at TIMESTAMPTZ,
  approved_by UUID,
  dispatched_at TIMESTAMPTZ,
  dispatched_by UUID,
  received_at TIMESTAMPTZ,
  received_by UUID,
  cancelled_at TIMESTAMPTZ,
  cancelled_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID,
  UNIQUE (tenant_id, transfer_no)
);

CREATE INDEX IF NOT EXISTS stock_transfers_tenant_status_idx ON manufacture.stock_transfers (tenant_id, status);
CREATE INDEX IF NOT EXISTS stock_transfers_from_wh_idx ON manufacture.stock_transfers (tenant_id, from_warehouse_id);
CREATE INDEX IF NOT EXISTS stock_transfers_to_wh_idx ON manufacture.stock_transfers (tenant_id, to_warehouse_id);

CREATE TABLE IF NOT EXISTS manufacture.stock_transfer_lines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  transfer_id UUID NOT NULL REFERENCES manufacture.stock_transfers(id) ON DELETE CASCADE,
  tenant_product_variant_id UUID NOT NULL,
  hsn_code VARCHAR(20),
  gst_percent DECIMAL(5,2) NOT NULL DEFAULT 0,
  quantity DECIMAL(14,4) NOT NULL,
  unit_cost DECIMAL(12,4) NOT NULL DEFAULT 0,
  taxable_value DECIMAL(14,2) NOT NULL DEFAULT 0,
  cgst_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  sgst_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  igst_amount DECIMAL(14,2) NOT NULL DEFAULT 0,
  line_total DECIMAL(14,2) NOT NULL DEFAULT 0,
  sort_order INT NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS stock_transfer_lines_transfer_idx ON manufacture.stock_transfer_lines (tenant_id, transfer_id);

CREATE TABLE IF NOT EXISTS manufacture.employee_warehouses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  employee_id UUID NOT NULL REFERENCES manufacture.employees(id) ON DELETE CASCADE,
  warehouse_id UUID NOT NULL,
  staff_role manufacture."ManufactureWarehouseStaffRole" NOT NULL DEFAULT 'KEEPER',
  is_primary BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_by UUID,
  UNIQUE (tenant_id, employee_id, warehouse_id)
);

CREATE INDEX IF NOT EXISTS employee_warehouses_wh_idx ON manufacture.employee_warehouses (tenant_id, warehouse_id);

-- Permissions
INSERT INTO identity.permissions (id, code, name, module, created_at, updated_at)
SELECT gen_random_uuid(), v.code, v.name, 'manufacture', NOW(), NOW()
FROM (VALUES
  ('manufacture.warehouse.read', 'View warehouses & stock locations'),
  ('manufacture.warehouse.manage', 'Create/edit warehouse GST profiles'),
  ('manufacture.warehouse.transfer', 'Create & dispatch stock transfers'),
  ('manufacture.warehouse.transfer.approve', 'Approve stock transfers'),
  ('manufacture.warehouse.receive', 'Receive inbound stock transfers')
) AS v(code, name)
WHERE NOT EXISTS (SELECT 1 FROM identity.permissions p WHERE p.code = v.code);

-- MFG_WAREHOUSE_SUPERVISOR role
INSERT INTO identity.roles (id, tenant_id, name, code, description, is_system, status, created_at, updated_at)
SELECT gen_random_uuid(), t.id, 'Warehouse Supervisor', 'MFG_WAREHOUSE_SUPERVISOR',
  'Multi-state warehouse — approve transfers, manage locations', true, 'ACTIVE', NOW(), NOW()
FROM identity.tenants t
WHERE t.deleted_at IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM identity.roles r WHERE r.tenant_id = t.id AND r.code = 'MFG_WAREHOUSE_SUPERVISOR' AND r.deleted_at IS NULL
  );

INSERT INTO identity.role_permissions (id, role_id, permission_id, created_at)
SELECT gen_random_uuid(), r.id, p.id, NOW()
FROM identity.roles r
CROSS JOIN identity.permissions p
WHERE r.code = 'MFG_WAREHOUSE_SUPERVISOR' AND r.deleted_at IS NULL
  AND p.code IN (
    'manufacture.read',
    'manufacture.grn',
    'manufacture.warehouse.read',
    'manufacture.warehouse.manage',
    'manufacture.warehouse.transfer',
    'manufacture.warehouse.transfer.approve',
    'manufacture.warehouse.receive'
  )
  AND NOT EXISTS (
    SELECT 1 FROM identity.role_permissions rp WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );

-- Grant warehouse perms to existing roles
INSERT INTO identity.role_permissions (id, role_id, permission_id, created_at)
SELECT gen_random_uuid(), r.id, p.id, NOW()
FROM identity.roles r
CROSS JOIN identity.permissions p
WHERE r.deleted_at IS NULL
  AND r.code IN ('MFG_OWNER', 'TENANT_ADMIN', 'MFG_PLANT_MANAGER')
  AND p.code IN (
    'manufacture.warehouse.read',
    'manufacture.warehouse.manage',
    'manufacture.warehouse.transfer',
    'manufacture.warehouse.transfer.approve',
    'manufacture.warehouse.receive'
  )
  AND NOT EXISTS (
    SELECT 1 FROM identity.role_permissions rp WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );

INSERT INTO identity.role_permissions (id, role_id, permission_id, created_at)
SELECT gen_random_uuid(), r.id, p.id, NOW()
FROM identity.roles r
CROSS JOIN identity.permissions p
WHERE r.deleted_at IS NULL
  AND r.code = 'MFG_STORE_KEEPER'
  AND p.code IN (
    'manufacture.warehouse.read',
    'manufacture.warehouse.transfer',
    'manufacture.warehouse.receive'
  )
  AND NOT EXISTS (
    SELECT 1 FROM identity.role_permissions rp WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );
