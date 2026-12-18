-- HRM permissions for manufacturing roles

INSERT INTO identity.permissions (id, code, name, module, created_at, updated_at)
SELECT gen_random_uuid(), v.code, v.name, 'manufacture', NOW(), NOW()
FROM (VALUES
  ('manufacture.hrm.read', 'View employees, attendance & payroll'),
  ('manufacture.hrm.manage', 'Manage HR masters, onboarding & payroll')
) AS v(code, name)
WHERE NOT EXISTS (
  SELECT 1 FROM identity.permissions p WHERE p.code = v.code
);

INSERT INTO identity.role_permissions (id, role_id, permission_id, created_at)
SELECT gen_random_uuid(), r.id, p.id, NOW()
FROM identity.roles r
CROSS JOIN identity.permissions p
WHERE p.code IN ('manufacture.hrm.read', 'manufacture.hrm.manage')
  AND r.code IN ('MFG_HR_MANAGER', 'MFG_OWNER', 'TENANT_ADMIN')
  AND NOT EXISTS (
    SELECT 1 FROM identity.role_permissions rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );

-- Accounts: read-only HR for payroll reconciliation
INSERT INTO identity.role_permissions (id, role_id, permission_id, created_at)
SELECT gen_random_uuid(), r.id, p.id, NOW()
FROM identity.roles r
CROSS JOIN identity.permissions p
WHERE p.code = 'manufacture.hrm.read'
  AND r.code = 'MFG_ACCOUNTANT'
  AND NOT EXISTS (
    SELECT 1 FROM identity.role_permissions rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );
