-- Grant manufacture.grn on plant / procurement / warehouse roles (idempotent).
-- Run on production if JWT still lacks grn after API deploy — users re-login after.
INSERT INTO identity.role_permissions (id, role_id, permission_id, created_at)
SELECT gen_random_uuid(), r.id, p.id, NOW()
FROM identity.roles r
CROSS JOIN identity.permissions p
WHERE p.code = 'manufacture.grn'
  AND r.code IN (
    'MFG_PLANT_MANAGER',
    'MFG_PROCUREMENT_MANAGER',
    'MFG_STORE_KEEPER',
    'MFG_WAREHOUSE_SUPERVISOR'
  )
  AND NOT EXISTS (
    SELECT 1 FROM identity.role_permissions rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );
