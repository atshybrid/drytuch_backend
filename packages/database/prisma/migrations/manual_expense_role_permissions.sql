-- Treasury expense permissions + role assignments (plant manager submit, accounts approve)

INSERT INTO identity.permissions (id, code, name, module, created_at, updated_at)
SELECT gen_random_uuid(), v.code, v.name, 'manufacture', NOW(), NOW()
FROM (VALUES
  ('manufacture.expense.read', 'View all expenses & income'),
  ('manufacture.expense.manage', 'Submit operational expenses'),
  ('manufacture.expense.approve', 'Approve expenses & income')
) AS v(code, name)
WHERE NOT EXISTS (
  SELECT 1 FROM identity.permissions p WHERE p.code = v.code
);

-- Plant manager: submit only
INSERT INTO identity.role_permissions (id, role_id, permission_id, created_at)
SELECT gen_random_uuid(), r.id, p.id, NOW()
FROM identity.roles r
CROSS JOIN identity.permissions p
WHERE p.code = 'manufacture.expense.manage'
  AND r.code = 'MFG_PLANT_MANAGER'
  AND NOT EXISTS (
    SELECT 1 FROM identity.role_permissions rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );

-- Accounts: read + manage + approve
INSERT INTO identity.role_permissions (id, role_id, permission_id, created_at)
SELECT gen_random_uuid(), r.id, p.id, NOW()
FROM identity.roles r
CROSS JOIN identity.permissions p
WHERE p.code IN (
    'manufacture.expense.read',
    'manufacture.expense.manage',
    'manufacture.expense.approve'
  )
  AND r.code = 'MFG_ACCOUNTANT'
  AND NOT EXISTS (
    SELECT 1 FROM identity.role_permissions rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );

-- Owner / tenant admin: full expense access
INSERT INTO identity.role_permissions (id, role_id, permission_id, created_at)
SELECT gen_random_uuid(), r.id, p.id, NOW()
FROM identity.roles r
CROSS JOIN identity.permissions p
WHERE p.code IN (
    'manufacture.expense.read',
    'manufacture.expense.manage',
    'manufacture.expense.approve'
  )
  AND r.code IN ('MFG_OWNER', 'TENANT_ADMIN')
  AND NOT EXISTS (
    SELECT 1 FROM identity.role_permissions rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );
