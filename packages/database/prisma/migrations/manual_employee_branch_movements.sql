-- Employee transfer (permanent) vs deputation (temporary branch assignment)
DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureEmployeeBranchMovementType" AS ENUM ('TRANSFER', 'DEPUTATION');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureEmployeeBranchMovementStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS manufacture.employee_branch_movements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL,
  movement_type manufacture."ManufactureEmployeeBranchMovementType" NOT NULL,
  employee_id uuid NOT NULL REFERENCES manufacture.employees(id) ON DELETE CASCADE,
  from_retail_branch_id uuid REFERENCES manufacture.retail_branches(id) ON DELETE SET NULL,
  to_retail_branch_id uuid NOT NULL REFERENCES manufacture.retail_branches(id) ON DELETE CASCADE,
  staff_role manufacture."ManufactureRetailBranchStaffRole" NOT NULL,
  to_legal_entity_id uuid,
  start_date date NOT NULL,
  end_date date,
  status manufacture."ManufactureEmployeeBranchMovementStatus" NOT NULL DEFAULT 'PENDING',
  notes text,
  rejected_reason text,
  approved_by uuid,
  approved_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS employee_branch_movements_tenant_employee_idx
  ON manufacture.employee_branch_movements (tenant_id, employee_id, start_date DESC);
CREATE INDEX IF NOT EXISTS employee_branch_movements_tenant_status_idx
  ON manufacture.employee_branch_movements (tenant_id, status);
CREATE INDEX IF NOT EXISTS employee_branch_movements_tenant_to_branch_idx
  ON manufacture.employee_branch_movements (tenant_id, to_retail_branch_id, start_date);
