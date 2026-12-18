-- Retail branch operating permissions — role assignments (best-practice defaults)

-- Branch counter staff (mobile ERP login)
INSERT INTO identity.role_permissions (id, role_id, permission_id, created_at)
SELECT gen_random_uuid(), r.id, p.id, NOW()
FROM identity.roles r
CROSS JOIN identity.permissions p
WHERE p.code IN ('manufacture.branch.sales', 'manufacture.branch.stock_request')
  AND r.code = 'MFG_EMPLOYEE'
  AND r.deleted_at IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM identity.role_permissions rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );

-- Field / counter sales executives
INSERT INTO identity.role_permissions (id, role_id, permission_id, created_at)
SELECT gen_random_uuid(), r.id, p.id, NOW()
FROM identity.roles r
CROSS JOIN identity.permissions p
WHERE p.code IN ('manufacture.branch.sales', 'manufacture.branch.stock_request')
  AND r.code = 'MFG_SALES_EXEC'
  AND r.deleted_at IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM identity.role_permissions rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );

-- Plant manager: branch team + settings (not counter sales unless assigned as staff)
INSERT INTO identity.role_permissions (id, role_id, permission_id, created_at)
SELECT gen_random_uuid(), r.id, p.id, NOW()
FROM identity.roles r
CROSS JOIN identity.permissions p
WHERE p.code = 'manufacture.branch.manage'
  AND r.code = 'MFG_PLANT_MANAGER'
  AND r.deleted_at IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM identity.role_permissions rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );

-- HR: staff approval workflow (manage uses existing hrm.manage for approve endpoints)
INSERT INTO identity.role_permissions (id, role_id, permission_id, created_at)
SELECT gen_random_uuid(), r.id, p.id, NOW()
FROM identity.roles r
CROSS JOIN identity.permissions p
WHERE p.code = 'manufacture.branch.manage'
  AND r.code = 'MFG_HR_MANAGER'
  AND r.deleted_at IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM identity.role_permissions rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );

-- Owner / tenant admin: full branch module
INSERT INTO identity.role_permissions (id, role_id, permission_id, created_at)
SELECT gen_random_uuid(), r.id, p.id, NOW()
FROM identity.roles r
CROSS JOIN identity.permissions p
WHERE p.code IN (
    'manufacture.branch.sales',
    'manufacture.branch.manage',
    'manufacture.branch.stock_request'
  )
  AND r.code IN ('MFG_OWNER', 'TENANT_ADMIN')
  AND r.deleted_at IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM identity.role_permissions rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );
