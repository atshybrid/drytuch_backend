-- Core manufacturing RBAC permissions (required for dashboard, nav, plant & trade modules).
-- Idempotent — safe on production and fresh local DBs.

INSERT INTO identity.permissions (id, code, name, module, created_at, updated_at)
SELECT gen_random_uuid(), v.code, v.name, 'manufacture', NOW(), NOW()
FROM (VALUES
  ('manufacture.read', 'Read manufacturing data'),
  ('manufacture.manage', 'Manage manufacturing settings & masters'),
  ('manufacture.po', 'Purchase orders'),
  ('manufacture.po.l1', 'PO L1 approval'),
  ('manufacture.po.l2', 'PO L2 approval'),
  ('manufacture.grn', 'Goods receipt (GRN)'),
  ('manufacture.qc', 'Quality release'),
  ('manufacture.production', 'Production & packing'),
  ('manufacture.bom', 'BOM recipes'),
  ('manufacture.trace', 'Batch genealogy / trace'),
  ('manufacture.ledger', 'Partner ledger & collections'),
  ('manufacture.reports', 'Manufacturing reports'),
  ('manufacture.sales.read', 'View B2B sales'),
  ('manufacture.sales.create', 'Create supply bills'),
  ('manufacture.sales.collect', 'Collect payments'),
  ('manufacture.sales.invoice', 'GST invoice actions'),
  ('manufacture.partner.credit', 'Partner credit control'),
  ('manufacture.gate.read', 'Gate pass read'),
  ('manufacture.gate.scan', 'Gate pass scan'),
  ('manufacture.branch.sales', 'Retail branch sales'),
  ('manufacture.branch.manage', 'Retail branch manage'),
  ('manufacture.branch.stock_request', 'Branch stock requests'),
  ('manufacture.hrm.leave.self', 'Employee self leave'),
  ('manufacture.warehouse.read', 'View warehouses & stock locations'),
  ('manufacture.warehouse.manage', 'Create/edit warehouse GST profiles'),
  ('manufacture.warehouse.transfer', 'Create & dispatch stock transfers'),
  ('manufacture.warehouse.transfer.approve', 'Approve stock transfers'),
  ('manufacture.warehouse.receive', 'Receive inbound stock transfers')
) AS v(code, name)
WHERE NOT EXISTS (SELECT 1 FROM identity.permissions p WHERE p.code = v.code);

-- Owner / tenant admin: full manufacturing module
INSERT INTO identity.role_permissions (id, role_id, permission_id, created_at)
SELECT gen_random_uuid(), r.id, p.id, NOW()
FROM identity.roles r
CROSS JOIN identity.permissions p
WHERE r.deleted_at IS NULL
  AND r.code IN ('MFG_OWNER', 'TENANT_ADMIN')
  AND p.code LIKE 'manufacture.%'
  AND NOT EXISTS (
    SELECT 1 FROM identity.role_permissions rp WHERE rp.role_id = r.id AND rp.permission_id = p.id
  );
