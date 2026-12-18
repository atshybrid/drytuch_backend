-- Gate pass exit photo + gate permissions
ALTER TABLE manufacture.gate_passes
  ADD COLUMN IF NOT EXISTS exit_photo_url text,
  ADD COLUMN IF NOT EXISTS exit_photo_name varchar(255);

INSERT INTO identity.permissions (id, code, name, module, created_at, updated_at)
SELECT gen_random_uuid(), v.code, v.name, 'manufacture', NOW(), NOW()
FROM (VALUES
  ('manufacture.gate.read', 'Read gate pass log'),
  ('manufacture.gate.scan', 'Scan gate pass QR & approve exit')
) AS v(code, name)
WHERE NOT EXISTS (
  SELECT 1 FROM identity.permissions p WHERE p.code = v.code
);

INSERT INTO identity.role_permissions (id, role_id, permission_id, created_at)
SELECT gen_random_uuid(), r.id, p.id, NOW()
FROM identity.roles r
CROSS JOIN identity.permissions p
WHERE p.code IN ('manufacture.gate.read', 'manufacture.gate.scan')
  AND r.code IN ('MFG_OWNER', 'TENANT_ADMIN', 'MFG_GATE_WATCHMAN', 'MFG_PLANT_MANAGER')
  AND NOT EXISTS (
    SELECT 1 FROM identity.role_permissions rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );
