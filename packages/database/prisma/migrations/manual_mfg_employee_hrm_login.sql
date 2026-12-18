-- Employee self-service login: MPIN must-change flag + MFG_EMPLOYEE role with attendance access
ALTER TABLE identity.users
  ADD COLUMN IF NOT EXISTS mpin_must_change BOOLEAN NOT NULL DEFAULT false;

INSERT INTO identity.permissions (id, code, name, module, created_at, updated_at)
SELECT gen_random_uuid(), v.code, v.name, 'manufacture', NOW(), NOW()
FROM (VALUES
  ('manufacture.hrm.leave.self', 'Apply and view own leave')
) AS v(code, name)
WHERE NOT EXISTS (
  SELECT 1 FROM identity.permissions p WHERE p.code = v.code
);

INSERT INTO identity.roles (id, tenant_id, name, code, description, is_system, status, created_at, updated_at)
SELECT gen_random_uuid(), t.id, 'Employee', 'MFG_EMPLOYEE', 'HRM self-service — attendance & leave', true, 'ACTIVE', NOW(), NOW()
FROM identity.tenants t
WHERE t.deleted_at IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM identity.roles r WHERE r.tenant_id = t.id AND r.code = 'MFG_EMPLOYEE' AND r.deleted_at IS NULL
  );

INSERT INTO identity.role_permissions (id, role_id, permission_id, created_at)
SELECT gen_random_uuid(), r.id, p.id, NOW()
FROM identity.roles r
CROSS JOIN identity.permissions p
WHERE r.code = 'MFG_EMPLOYEE'
  AND r.deleted_at IS NULL
  AND p.code IN (
    'manufacture.hrm.attendance.self',
    'manufacture.hrm.leave.self',
    'manufacture.read'
  )
  AND NOT EXISTS (
    SELECT 1 FROM identity.role_permissions rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );
