-- DESTRUCTIVE (local only) — deletes manufacturing tenant operational data.
-- NOT run by deploy-remote.sh. Backup first: make db-backup
--
-- KEEPS: users, roles, role_permissions, user_roles, tenant, manufacture.settings shell
-- CLEARS: products, partners, sales, stock, org structure, HRM data, transactions
--
-- Usage:
--   make db-backup
--   psql "$DATABASE_URL" -f infrastructure/local/mfg-staging-reset.sql

DO $$
DECLARE
  tid UUID;
  r RECORD;
  kept_users INT;
BEGIN
  SELECT t.id INTO tid
  FROM identity.tenants t
  JOIN master.industries i ON i.id = t.industry_id
  WHERE t.deleted_at IS NULL
    AND i.code = 'MANUFACTURING'
  ORDER BY t.created_at ASC
  LIMIT 1;

  IF tid IS NULL THEN
    SELECT tenant_id INTO tid FROM manufacture.settings LIMIT 1;
  END IF;

  IF tid IS NULL THEN
    RAISE EXCEPTION 'Manufacturing tenant not found — run db:seed first';
  END IF;

  RAISE NOTICE 'Manufacturing staging reset — tenant %', tid;

  PERFORM set_config('session_replication_role', 'replica', true);

  DELETE FROM manufacture.supply_bill_lines
  WHERE supply_bill_id IN (SELECT id FROM manufacture.supply_bills WHERE tenant_id = tid);
  DELETE FROM manufacture.purchase_order_lines
  WHERE purchase_order_id IN (SELECT id FROM manufacture.purchase_orders WHERE tenant_id = tid);
  DELETE FROM manufacture.grn_lines
  WHERE grn_id IN (SELECT id FROM manufacture.grns WHERE tenant_id = tid);
  DELETE FROM manufacture.bom_lines
  WHERE bom_id IN (SELECT id FROM manufacture.boms WHERE tenant_id = tid);
  DELETE FROM manufacture.interest_slab_tiers
  WHERE slab_id IN (SELECT id FROM manufacture.interest_slabs WHERE tenant_id = tid);
  DELETE FROM manufacture.payroll_lines
  WHERE payroll_run_id IN (SELECT id FROM manufacture.payroll_runs WHERE tenant_id = tid);

  FOR r IN
    SELECT c.table_name
    FROM information_schema.columns c
    WHERE c.table_schema = 'manufacture'
      AND c.column_name = 'tenant_id'
      AND c.table_name <> 'settings'
    ORDER BY c.table_name
  LOOP
    EXECUTE format('DELETE FROM manufacture.%I WHERE tenant_id = %L', r.table_name, tid);
    RAISE NOTICE 'manufacture.% cleared', r.table_name;
  END LOOP;

  DELETE FROM catalog.tenant_product_variants WHERE tenant_id = tid;
  DELETE FROM catalog.tenant_products WHERE tenant_id = tid;
  DELETE FROM catalog.tenant_brands WHERE tenant_id = tid;
  DELETE FROM catalog.global_products WHERE tenant_id = tid;

  DELETE FROM inventory.stock_ledger_entries WHERE tenant_id = tid;
  DELETE FROM inventory.stock_reservations WHERE tenant_id = tid;
  DELETE FROM inventory.stock_balances WHERE tenant_id = tid;

  DELETE FROM sales.sales_invoice_lines
  WHERE sales_invoice_id IN (SELECT id FROM sales.sales_invoices WHERE tenant_id = tid);
  DELETE FROM sales.sales_invoices WHERE tenant_id = tid;
  DELETE FROM purchase.purchase_invoice_lines
  WHERE purchase_invoice_id IN (SELECT id FROM purchase.purchase_invoices WHERE tenant_id = tid);
  DELETE FROM purchase.purchase_invoices WHERE tenant_id = tid;

  DELETE FROM crm.business_partner_tags WHERE tenant_id = tid;
  DELETE FROM crm.business_partners WHERE tenant_id = tid;
  DELETE FROM crm.routes WHERE tenant_id = tid;

  DELETE FROM identity.warehouses WHERE tenant_id = tid;
  DELETE FROM identity.branches WHERE tenant_id = tid;
  DELETE FROM identity.business_units WHERE tenant_id = tid;
  DELETE FROM identity.legal_entities WHERE tenant_id = tid;

  DELETE FROM identity.refresh_tokens
  WHERE user_id IN (SELECT id FROM identity.users WHERE tenant_id = tid);

  DELETE FROM audit.audit_logs WHERE tenant_id = tid;
  DELETE FROM audit.login_logs WHERE tenant_id = tid;

  PERFORM set_config('session_replication_role', 'origin', true);

  UPDATE manufacture.settings SET
    legal_entity_id = NULL,
    gstin = NULL,
    pan = NULL,
    address = NULL,
    city = NULL,
    state = NULL,
    pincode = NULL,
    logo_url = NULL,
    invoice_stamp_url = NULL,
    invoice_signature_url = NULL,
    invoice_config = '{}'::jsonb,
    finance_config = '{}'::jsonb,
    hrm_config = '{}'::jsonb,
    branch_config = '{"enabled": true, "subIndustry": "honey"}'::jsonb,
    updated_at = NOW()
  WHERE tenant_id = tid;

  SELECT count(*) INTO kept_users
  FROM identity.users
  WHERE tenant_id = tid AND deleted_at IS NULL;

  RAISE NOTICE 'Reset complete. Login users kept: %', kept_users;
END $$;

SELECT u.mobile, u.email, u.first_name, r.code AS role
FROM identity.users u
LEFT JOIN identity.user_roles ur ON ur.user_id = u.id
LEFT JOIN identity.roles r ON r.id = ur.role_id
JOIN identity.tenants t ON t.id = u.tenant_id
JOIN master.industries i ON i.id = t.industry_id
WHERE u.deleted_at IS NULL
  AND i.code = 'MANUFACTURING'
  AND u.mobile IS NOT NULL
ORDER BY u.mobile, r.code;
