-- Local full wipe — keep ONLY manufacturing owner (9876543210 / MPIN 3210).
-- Clears ALL tenant operational data across schemas; removes every other user & tenant.
--
-- Usage:
--   psql "$DATABASE_URL" -f infrastructure/local/local-wipe-keep-owner-only.sql

DO $$
DECLARE
  owner_id UUID;
  mfg_tid UUID;
  r RECORD;
BEGIN
  SELECT u.id, u.tenant_id
  INTO owner_id, mfg_tid
  FROM identity.users u
  JOIN identity.tenants t ON t.id = u.tenant_id
  JOIN master.industries i ON i.id = t.industry_id
  WHERE u.mobile = '9876543210'
    AND u.deleted_at IS NULL
    AND i.code = 'MANUFACTURING'
  ORDER BY u.created_at ASC
  LIMIT 1;

  IF owner_id IS NULL THEN
    RAISE EXCEPTION 'Owner 9876543210 not found — run: pnpm db:seed && pnpm --filter @gumasta/database db:seed-mfg-staging';
  END IF;

  RAISE NOTICE 'Wiping all data — keeping owner % on tenant %', owner_id, mfg_tid;

  PERFORM set_config('session_replication_role', 'replica', true);

  -- Manufacture child rows (no tenant_id on line tables)
  DELETE FROM manufacture.supply_bill_lines;
  DELETE FROM manufacture.purchase_order_lines;
  DELETE FROM manufacture.grn_lines;
  DELETE FROM manufacture.bom_lines;
  DELETE FROM manufacture.interest_slab_tiers;
  DELETE FROM manufacture.payroll_lines;

  -- All manufacture tenant tables except settings shell
  FOR r IN
    SELECT c.table_name
    FROM information_schema.columns c
    WHERE c.table_schema = 'manufacture'
      AND c.column_name = 'tenant_id'
      AND c.table_name <> 'settings'
    ORDER BY c.table_name
  LOOP
    EXECUTE format('DELETE FROM manufacture.%I', r.table_name);
  END LOOP;

  -- Catalog / inventory / sales / purchase / CRM (all tenants)
  DELETE FROM catalog.tenant_product_variants;
  DELETE FROM catalog.tenant_products;
  DELETE FROM catalog.tenant_brands;
  DELETE FROM catalog.global_products;

  DELETE FROM inventory.stock_ledger_entries;
  DELETE FROM inventory.stock_reservations;
  DELETE FROM inventory.stock_balances;

  DELETE FROM sales.sales_invoice_lines;
  DELETE FROM sales.sales_invoices;
  DELETE FROM purchase.purchase_invoice_lines;
  DELETE FROM purchase.purchase_invoices;

  DELETE FROM crm.business_partner_tags;
  DELETE FROM crm.business_partners;
  DELETE FROM crm.routes;

  -- Other industry modules (all tenants)
  FOR r IN
    SELECT table_schema, table_name
    FROM information_schema.columns
    WHERE column_name = 'tenant_id'
      AND table_schema IN ('ecommerce', 'cafe', 'salon', 'workspace', 'growth', 'subscription')
    ORDER BY table_schema, table_name
  LOOP
    EXECUTE format('DELETE FROM %I.%I', r.table_schema, r.table_name);
  END LOOP;

  -- Org structure (all tenants)
  DELETE FROM identity.warehouses;
  DELETE FROM identity.branches;
  DELETE FROM identity.business_units;
  DELETE FROM identity.legal_entities;

  -- Sessions & audit
  DELETE FROM identity.refresh_tokens;
  DELETE FROM audit.audit_logs;
  DELETE FROM audit.login_logs;

  -- Users — keep owner only
  DELETE FROM identity.user_roles WHERE user_id <> owner_id;
  DELETE FROM identity.users WHERE id <> owner_id;

  -- Tenants — keep manufacturing tenant only
  DELETE FROM identity.tenants WHERE id <> mfg_tid;

  PERFORM set_config('session_replication_role', 'origin', true);

  -- Reset manufacture settings shell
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
  WHERE tenant_id = mfg_tid;

  RAISE NOTICE 'Wipe complete — only owner login remains';
END $$;

SELECT u.mobile, u.email, u.first_name, u.last_name, t.business_name, r.code AS role
FROM identity.users u
JOIN identity.tenants t ON t.id = u.tenant_id
LEFT JOIN identity.user_roles ur ON ur.user_id = u.id
LEFT JOIN identity.roles r ON r.id = ur.role_id
WHERE u.deleted_at IS NULL
ORDER BY u.mobile, r.code;
