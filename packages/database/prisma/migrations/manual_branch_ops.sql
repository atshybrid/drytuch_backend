-- Branch tools / hygiene catalog + logs (manufacture schema)
CREATE TYPE manufacture."ManufactureBranchOpsKind" AS ENUM ('MAINTENANCE', 'HYGIENE');

CREATE TABLE manufacture.branch_ops_catalog (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  kind manufacture."ManufactureBranchOpsKind" NOT NULL,
  name VARCHAR(200) NOT NULL,
  description VARCHAR(500),
  interval_days INT,
  requires_amount BOOLEAN NOT NULL DEFAULT false,
  requires_photo BOOLEAN NOT NULL DEFAULT true,
  sort_order INT NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID
);

CREATE INDEX branch_ops_catalog_tenant_kind_idx
  ON manufacture.branch_ops_catalog (tenant_id, kind, active, sort_order);

CREATE TABLE manufacture.branch_ops_catalog_branches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  catalog_item_id UUID NOT NULL REFERENCES manufacture.branch_ops_catalog(id) ON DELETE CASCADE,
  retail_branch_id UUID NOT NULL REFERENCES manufacture.retail_branches(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (catalog_item_id, retail_branch_id)
);

CREATE INDEX branch_ops_catalog_branches_branch_idx
  ON manufacture.branch_ops_catalog_branches (retail_branch_id);

CREATE TABLE manufacture.branch_ops_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  retail_branch_id UUID NOT NULL REFERENCES manufacture.retail_branches(id) ON DELETE CASCADE,
  catalog_item_id UUID NOT NULL REFERENCES manufacture.branch_ops_catalog(id) ON DELETE RESTRICT,
  event_date DATE NOT NULL,
  vendor_name VARCHAR(255),
  description TEXT,
  amount_inr DECIMAL(14, 2),
  invoice_doc_url VARCHAR(500),
  photo_urls TEXT[] NOT NULL DEFAULT '{}',
  logged_by_user_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX branch_ops_logs_branch_date_idx
  ON manufacture.branch_ops_logs (tenant_id, retail_branch_id, event_date);

CREATE INDEX branch_ops_logs_item_date_idx
  ON manufacture.branch_ops_logs (tenant_id, catalog_item_id, event_date);
