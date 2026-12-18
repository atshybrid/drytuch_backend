-- Ecommerce store mobile desk roles (STORE_OPERATIONS, FULFILLMENT) + permissions.
-- Run once on the active DATABASE_URL.

INSERT INTO identity.permissions (id, code, name, module, description, created_at, updated_at)
VALUES
  (gen_random_uuid(), 'store.orders.manage', 'Manage store orders & shipping', 'sales', 'Ecommerce admin: orders, COD collect, Delhivery', NOW(), NOW()),
  (gen_random_uuid(), 'store.fulfill.pack', 'Pack store orders', 'sales', 'Ecommerce pack queue only', NOW(), NOW())
ON CONFLICT (code) DO NOTHING;

INSERT INTO identity.role_permissions (id, role_id, permission_id, created_at)
SELECT gen_random_uuid(), r.id, p.id, NOW()
FROM identity.roles r
CROSS JOIN identity.permissions p
WHERE p.code = 'store.orders.manage'
  AND r.code = 'STORE_OPERATIONS'
  AND r.deleted_at IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM identity.role_permissions rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );

INSERT INTO identity.role_permissions (id, role_id, permission_id, created_at)
SELECT gen_random_uuid(), r.id, p.id, NOW()
FROM identity.roles r
CROSS JOIN identity.permissions p
WHERE p.code = 'store.fulfill.pack'
  AND r.code = 'FULFILLMENT'
  AND r.deleted_at IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM identity.role_permissions rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );

-- Create system roles per tenant (if missing)
INSERT INTO identity.roles (id, tenant_id, name, code, is_system, status, created_at, updated_at)
SELECT gen_random_uuid(), t.id, 'Store operations', 'STORE_OPERATIONS', true, 'ACTIVE', NOW(), NOW()
FROM identity.tenants t
WHERE t.deleted_at IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM identity.roles r
    WHERE r.tenant_id = t.id AND r.code = 'STORE_OPERATIONS' AND r.deleted_at IS NULL
  );

INSERT INTO identity.roles (id, tenant_id, name, code, is_system, status, created_at, updated_at)
SELECT gen_random_uuid(), t.id, 'Fulfillment', 'FULFILLMENT', true, 'ACTIVE', NOW(), NOW()
FROM identity.tenants t
WHERE t.deleted_at IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM identity.roles r
    WHERE r.tenant_id = t.id AND r.code = 'FULFILLMENT' AND r.deleted_at IS NULL
  );

-- Link permissions after roles exist
INSERT INTO identity.role_permissions (id, role_id, permission_id, created_at)
SELECT gen_random_uuid(), r.id, p.id, NOW()
FROM identity.roles r
CROSS JOIN identity.permissions p
WHERE p.code = 'store.orders.manage'
  AND r.code = 'STORE_OPERATIONS'
  AND r.deleted_at IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM identity.role_permissions rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );

INSERT INTO identity.role_permissions (id, role_id, permission_id, created_at)
SELECT gen_random_uuid(), r.id, p.id, NOW()
FROM identity.roles r
CROSS JOIN identity.permissions p
WHERE p.code = 'store.fulfill.pack'
  AND r.code = 'FULFILLMENT'
  AND r.deleted_at IS NULL
  AND NOT EXISTS (
    SELECT 1 FROM identity.role_permissions rp
    WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );
