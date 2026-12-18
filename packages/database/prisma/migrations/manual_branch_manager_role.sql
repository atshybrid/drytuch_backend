-- MFG_BRANCH_MANAGER role permissions (retail branch desk — no manufacture.manage)

INSERT INTO identity.role_permissions (id, role_id, permission_id, created_at)
SELECT gen_random_uuid(), r.id, p.id, NOW()
FROM identity.roles r
CROSS JOIN identity.permissions p
WHERE p.code IN (
    'manufacture.read',
    'manufacture.branch.sales',
    'manufacture.branch.stock_request',
    'manufacture.branch.manage',
    'manufacture.expense.manage',
    'manufacture.reports',
    'manufacture.hrm.read',
    'manufacture.hrm.attendance.self',
    'manufacture.hrm.leave.self'
  )
  AND r.code = 'MFG_BRANCH_MANAGER'
  AND r.deleted_at IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM identity.role_permissions rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );
