-- HRM attendance self-service and approval permissions

INSERT INTO identity.permissions (id, code, name, module, created_at, updated_at)
SELECT gen_random_uuid(), v.code, v.name, 'manufacture', NOW(), NOW()
FROM (VALUES
  ('manufacture.hrm.attendance.self', 'Employee self attendance punch'),
  ('manufacture.hrm.attendance.approve', 'Approve attendance corrections & review flags')
) AS v(code, name)
WHERE NOT EXISTS (
  SELECT 1 FROM identity.permissions p WHERE p.code = v.code
);

-- HR managers and owners get self + approve
INSERT INTO identity.role_permissions (id, role_id, permission_id, created_at)
SELECT gen_random_uuid(), r.id, p.id, NOW()
FROM identity.roles r
CROSS JOIN identity.permissions p
WHERE p.code IN ('manufacture.hrm.attendance.self', 'manufacture.hrm.attendance.approve')
  AND r.code IN ('MFG_HR_MANAGER', 'MFG_OWNER', 'TENANT_ADMIN')
  AND NOT EXISTS (
    SELECT 1 FROM identity.role_permissions rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );

-- Field/sales execs: self punch only (if role exists)
INSERT INTO identity.role_permissions (id, role_id, permission_id, created_at)
SELECT gen_random_uuid(), r.id, p.id, NOW()
FROM identity.roles r
CROSS JOIN identity.permissions p
WHERE p.code = 'manufacture.hrm.attendance.self'
  AND r.code IN ('MFG_SALES_EXEC', 'MFG_MARKETING_EXEC', 'MFG_EMPLOYEE', 'MFG_BRANCH_MANAGER', 'MFG_PLANT_MANAGER', 'MFG_STORE_KEEPER', 'MFG_QC_INSPECTOR', 'MFG_GATE_WATCHMAN')
  AND NOT EXISTS (
    SELECT 1 FROM identity.role_permissions rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );
