-- Child company depot stock admin (MFG_TRADE_DEPOT_STOCK_ADMIN)
INSERT INTO identity.roles (id, tenant_id, code, name, description, status, created_at, updated_at)
SELECT gen_random_uuid(), t.id, 'MFG_TRADE_DEPOT_STOCK_ADMIN', 'Child company stock admin',
       'Company depot — stock, IC replenishment, branch transfers, returns', 'ACTIVE', NOW(), NOW()
FROM tenant.tenants t
WHERE NOT EXISTS (
  SELECT 1 FROM identity.roles r
  WHERE r.tenant_id = t.id AND r.code = 'MFG_TRADE_DEPOT_STOCK_ADMIN' AND r.deleted_at IS NULL
);

INSERT INTO identity.role_permissions (id, role_id, permission_id, created_at)
SELECT gen_random_uuid(), r.id, p.id, NOW()
FROM identity.roles r
JOIN identity.permissions p ON p.code IN (
  'manufacture.read',
  'manufacture.warehouse.read',
  'manufacture.warehouse.transfer',
  'manufacture.warehouse.receive',
  'manufacture.warehouse.transfer.approve',
  'inventory.stock.read',
  'manufacture.hrm.attendance.self',
  'manufacture.hrm.leave.self'
)
WHERE r.code = 'MFG_TRADE_DEPOT_STOCK_ADMIN' AND r.deleted_at IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM identity.role_permissions rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );
