-- MANUAL ONLY — wipes operational data for Vedic Hivery / Cofoods manufacturing tenant.
-- KEEPS: identity.users (mobile + MPIN logins), roles, user_roles, tenant row, manufacture.settings shell.
-- CLEARS: branches, sales, stock, HRM records, products, warehouses, partners, inventory, etc.
--
-- Usage on server:
--   docker exec -i gumasta-gumasta-db-1 psql -U postgres -d gumasta \
--     -f /opt/gumasta/infrastructure/coolify/cofoods-manufacturing-reset-data.sql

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
    AND (
      t.id = '2ee13a0d-1512-4498-abc1-c98ce1c9e76c'::uuid
      OR t.business_name ILIKE '%vedic%hivery%'
      OR t.business_name ILIKE '%vedic hivery%'
    )
  ORDER BY CASE WHEN t.id = '2ee13a0d-1512-4498-abc1-c98ce1c9e76c'::uuid THEN 0 ELSE 1 END
  LIMIT 1;

  IF tid IS NULL THEN
    SELECT tenant_id INTO tid FROM manufacture.settings LIMIT 1;
  END IF;

  IF tid IS NULL THEN
    RAISE EXCEPTION 'Manufacturing tenant not found';
  END IF;

  RAISE NOTICE 'Cofoods / Vedic Hivery reset — tenant %', tid;

  PERFORM set_config('session_replication_role', 'replica', true);

  -- Child rows without tenant_id (6 tables in manufacture schema)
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

  -- All manufacture tables with tenant_id (except settings)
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

  -- Catalog (tenant-scoped)
  DELETE FROM catalog.tenant_product_variants WHERE tenant_id = tid;
  DELETE FROM catalog.tenant_products WHERE tenant_id = tid;
  DELETE FROM catalog.tenant_brands WHERE tenant_id = tid;
  DELETE FROM catalog.global_products WHERE tenant_id = tid;

  -- Inventory
  DELETE FROM inventory.stock_ledger_entries WHERE tenant_id = tid;
  DELETE FROM inventory.stock_reservations WHERE tenant_id = tid;
  DELETE FROM inventory.stock_balances WHERE tenant_id = tid;

  -- Sales / purchase
  DELETE FROM sales.sales_invoice_lines
  WHERE sales_invoice_id IN (SELECT id FROM sales.sales_invoices WHERE tenant_id = tid);
  DELETE FROM sales.sales_invoices WHERE tenant_id = tid;
  DELETE FROM purchase.purchase_invoice_lines
  WHERE purchase_invoice_id IN (SELECT id FROM purchase.purchase_invoices WHERE tenant_id = tid);
  DELETE FROM purchase.purchase_invoices WHERE tenant_id = tid;

  -- CRM partners
  DELETE FROM crm.business_partner_tags WHERE tenant_id = tid;
  DELETE FROM crm.business_partners WHERE tenant_id = tid;
  DELETE FROM crm.routes WHERE tenant_id = tid;

  -- Org structure (re-create in setup wizard)
  DELETE FROM identity.warehouses WHERE tenant_id = tid;
  DELETE FROM identity.branches WHERE tenant_id = tid;
  DELETE FROM identity.business_units WHERE tenant_id = tid;
  DELETE FROM identity.legal_entities WHERE tenant_id = tid;

  -- Sessions (users must sign in again)
  DELETE FROM identity.refresh_tokens
  WHERE user_id IN (SELECT id FROM identity.users WHERE tenant_id = tid);

  -- Audit noise
  DELETE FROM audit.audit_logs WHERE tenant_id = tid;
  DELETE FROM audit.login_logs WHERE tenant_id = tid;

  PERFORM set_config('session_replication_role', 'origin', true);

  -- Reset settings shell — keep business name, clear operational config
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

-- Verify logins preserved
SELECT u.mobile, u.email, u.first_name, u.last_name, u.status
FROM identity.users u
JOIN identity.tenants t ON t.id = u.tenant_id
JOIN master.industries i ON i.id = t.industry_id
WHERE u.deleted_at IS NULL
  AND i.code = 'MANUFACTURING'
  AND t.id = '2ee13a0d-1512-4498-abc1-c98ce1c9e76c'::uuid
  AND u.mobile IS NOT NULL
ORDER BY u.mobile;
