-- Collection approval permission (maker-checker for sales exec vs accounts/owner)
INSERT INTO identity.permissions (id, code, name, module, created_at, updated_at)
SELECT gen_random_uuid(), 'manufacture.sales.collect.approve', 'Approve customer collections', 'manufacture', NOW(), NOW()
WHERE NOT EXISTS (
  SELECT 1 FROM identity.permissions WHERE code = 'manufacture.sales.collect.approve'
);

INSERT INTO identity.role_permissions (id, role_id, permission_id, created_at)
SELECT gen_random_uuid(), r.id, p.id, NOW()
FROM identity.roles r
CROSS JOIN identity.permissions p
WHERE p.code = 'manufacture.sales.collect.approve'
  AND r.code IN ('MFG_OWNER', 'TENANT_ADMIN', 'MFG_ACCOUNTANT')
  AND NOT EXISTS (
    SELECT 1 FROM identity.role_permissions rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );
