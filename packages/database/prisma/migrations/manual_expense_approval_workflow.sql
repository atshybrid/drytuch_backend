-- 3-level expense approval: manager → accounts → owner

DO $$ BEGIN
  CREATE TYPE manufacture.expense_approval_stage AS ENUM (
    'PENDING_MANAGER',
    'PENDING_ACCOUNTS',
    'PENDING_OWNER',
    'APPROVED',
    'REJECTED'
  );
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE manufacture.expenses
  ADD COLUMN IF NOT EXISTS approval_stage VARCHAR(30) NOT NULL DEFAULT 'APPROVED',
  ADD COLUMN IF NOT EXISTS manager_approved_by UUID,
  ADD COLUMN IF NOT EXISTS manager_approved_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS accounts_approved_by UUID,
  ADD COLUMN IF NOT EXISTS accounts_approved_at TIMESTAMPTZ;

UPDATE manufacture.expenses
SET approval_stage = CASE
  WHEN approval_status = 'REJECTED' THEN 'REJECTED'
  WHEN approval_status = 'APPROVED' THEN 'APPROVED'
  ELSE 'PENDING_MANAGER'
END
WHERE approval_stage = 'APPROVED' AND approval_status = 'PENDING_APPROVAL';

CREATE INDEX IF NOT EXISTS expenses_tenant_approval_stage_idx
  ON manufacture.expenses (tenant_id, approval_stage);

-- Biller: submit personal expenses + self attendance (if not already)
INSERT INTO identity.role_permissions (id, role_id, permission_id, created_at)
SELECT gen_random_uuid(), r.id, p.id, NOW()
FROM identity.roles r
CROSS JOIN identity.permissions p
WHERE p.code IN (
    'manufacture.expense.manage',
    'manufacture.hrm.attendance.self'
  )
  AND r.code = 'MFG_EMPLOYEE'
  AND r.deleted_at IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM identity.role_permissions rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );
