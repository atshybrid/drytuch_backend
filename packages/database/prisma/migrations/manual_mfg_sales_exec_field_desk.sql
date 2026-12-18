-- Field sales / marketing mobile desk — JWT must include manufacture.field.desk (not retail branch only).
-- Run: psql "$DATABASE_URL" -f packages/database/prisma/migrations/manual_mfg_sales_exec_field_desk.sql

INSERT INTO identity.permissions (id, code, name, module, created_at, updated_at)
SELECT gen_random_uuid(), v.code, v.name, 'manufacture', NOW(), NOW()
FROM (VALUES
  ('manufacture.field.desk', 'Field rep mobile desk'),
  ('manufacture.field.cash.handover', 'Submit field cash handover'),
  ('manufacture.fleet.log', 'Fleet odometer logs (field)')
) AS v(code, name)
WHERE NOT EXISTS (SELECT 1 FROM identity.permissions p WHERE p.code = v.code);

INSERT INTO identity.role_permissions (id, role_id, permission_id, created_at)
SELECT gen_random_uuid(), r.id, p.id, NOW()
FROM identity.roles r
CROSS JOIN identity.permissions p
WHERE r.deleted_at IS NULL
  AND r.code IN ('MFG_SALES_EXEC', 'MFG_MARKETING_EXEC', 'MFG_FIELD_REP')
  AND p.code IN (
    'manufacture.field.desk',
    'manufacture.field.cash.handover',
    'manufacture.fleet.log'
  )
  AND NOT EXISTS (
    SELECT 1 FROM identity.role_permissions rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );

-- Sales exec field billing (may already exist from other seeds)
INSERT INTO identity.role_permissions (id, role_id, permission_id, created_at)
SELECT gen_random_uuid(), r.id, p.id, NOW()
FROM identity.roles r
CROSS JOIN identity.permissions p
WHERE r.deleted_at IS NULL
  AND r.code = 'MFG_SALES_EXEC'
  AND p.code IN (
    'manufacture.sales.read',
    'manufacture.sales.create',
    'manufacture.sales.collect'
  )
  AND NOT EXISTS (
    SELECT 1 FROM identity.role_permissions rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );
