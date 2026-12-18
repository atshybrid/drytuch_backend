-- COF Naturals — BSR-00009 / ST-2026-0010 (HIVERIKAA) qty correction.
-- Bug: depot dispatch saved 1+1 for Litchi/Wild; transfer + ledger must match request (100 / 72).
-- READ ONLY preview first; apply block runs in one transaction.
--
-- Run on Coolify:
--   ssh -i ~/.ssh/coolify root@168.144.69.31
--   cd /opt/gumasta && docker compose exec -T gumasta-db psql -U postgres -d gumasta -v ON_ERROR_STOP=1 \
--     -f infrastructure/coolify/cof-bsr-00009-hiverika-st-qty-fix.sql

\echo '=== BEFORE ==='
SELECT st.transfer_no, tpv.sku, stl.quantity
FROM manufacture.stock_transfer_lines stl
JOIN manufacture.stock_transfers st ON st.id = stl.transfer_id
JOIN catalog.tenant_product_variants tpv ON tpv.id = stl.tenant_product_variant_id
WHERE st.transfer_no = 'ST-2026-0010'
ORDER BY tpv.sku;

SELECT r.request_no, r.dispatch_lines::text
FROM manufacture.retail_branch_stock_requests r
WHERE r.request_no = 'BSR-00009'
  AND r.tenant_id = (SELECT id FROM identity.tenants WHERE business_name = 'COF Naturals' AND deleted_at IS NULL LIMIT 1);

BEGIN;

-- 1) Transfer lines → full branch-request qty on this ST (Ajwain already 76)
UPDATE manufacture.stock_transfer_lines stl
SET
  quantity = v.new_qty,
  line_total = ROUND(v.new_qty * stl.unit_cost, 2)
FROM (
  VALUES
    ('eca6ade7-a123-442e-a258-5f5bd268a424'::uuid, 100::numeric),
    ('064dd776-fbe8-4177-98d4-7b1d9865f515'::uuid, 72::numeric)
) AS v(line_id, new_qty)
WHERE stl.id = v.line_id;

UPDATE manufacture.stock_transfers st
SET
  grand_total = (
    SELECT COALESCE(SUM(stl.line_total), 0)
    FROM manufacture.stock_transfer_lines stl
    WHERE stl.transfer_id = st.id
  ),
  updated_at = NOW()
WHERE st.transfer_no = 'ST-2026-0010'
  AND st.tenant_id = (SELECT id FROM identity.tenants WHERE business_name = 'COF Naturals' AND deleted_at IS NULL LIMIT 1);

-- 2) Extra depot OUT (already posted 1 each; add delta to reach 100 / 72)
DO $$
DECLARE
  v_tenant uuid;
  v_depot uuid := '370d8a1b-9359-4a72-aa65-ae31d40d05f7';
  v_litchi uuid := '5149ddb0-6577-497f-8982-d0da0934367d';
  v_wild uuid := '7ac5d625-2efe-4fde-92ac-3282634d3e5c';
  v_add_litchi numeric := 99;
  v_add_wild numeric := 71;
  v_bal numeric;
  v_new numeric;
  v_uc_litchi numeric := 476.19;
  v_uc_wild numeric := 952.38;
BEGIN
  SELECT id INTO v_tenant FROM identity.tenants WHERE business_name = 'COF Naturals' AND deleted_at IS NULL LIMIT 1;

  -- Litchi
  SELECT quantity_on_hand INTO v_bal
  FROM inventory.stock_balances
  WHERE tenant_id = v_tenant AND warehouse_id = v_depot AND tenant_product_variant_id = v_litchi
  FOR UPDATE;
  IF v_bal IS NULL OR v_bal < v_add_litchi THEN
    RAISE EXCEPTION 'Insufficient Litchi at depot: have %, need extra %', COALESCE(v_bal, 0), v_add_litchi;
  END IF;
  v_new := v_bal - v_add_litchi;
  UPDATE inventory.stock_balances SET quantity_on_hand = v_new, updated_at = NOW()
  WHERE tenant_id = v_tenant AND warehouse_id = v_depot AND tenant_product_variant_id = v_litchi;
  INSERT INTO inventory.stock_ledger_entries (
    id, tenant_id, warehouse_id, tenant_product_variant_id, entry_type, entry_date,
    quantity_in, quantity_out, balance_after, unit_cost, notes, created_at
  ) VALUES (
    gen_random_uuid(), v_tenant, v_depot, v_litchi, 'TRANSFER_OUT', CURRENT_DATE,
    0, v_add_litchi, v_new, v_uc_litchi, 'ST:ST-2026-0010:OUT-ADJ-BSR-00009', NOW()
  );

  -- Wild
  SELECT quantity_on_hand INTO v_bal
  FROM inventory.stock_balances
  WHERE tenant_id = v_tenant AND warehouse_id = v_depot AND tenant_product_variant_id = v_wild
  FOR UPDATE;
  IF v_bal IS NULL OR v_bal < v_add_wild THEN
    RAISE EXCEPTION 'Insufficient Wild at depot: have %, need extra %', COALESCE(v_bal, 0), v_add_wild;
  END IF;
  v_new := v_bal - v_add_wild;
  UPDATE inventory.stock_balances SET quantity_on_hand = v_new, updated_at = NOW()
  WHERE tenant_id = v_tenant AND warehouse_id = v_depot AND tenant_product_variant_id = v_wild;
  INSERT INTO inventory.stock_ledger_entries (
    id, tenant_id, warehouse_id, tenant_product_variant_id, entry_type, entry_date,
    quantity_in, quantity_out, balance_after, unit_cost, notes, created_at
  ) VALUES (
    gen_random_uuid(), v_tenant, v_depot, v_wild, 'TRANSFER_OUT', CURRENT_DATE,
    0, v_add_wild, v_new, v_uc_wild, 'ST:ST-2026-0010:OUT-ADJ-BSR-00009', NOW()
  );
END $$;

-- 3) BSR dispatch_lines JSON (UI + receive)
UPDATE manufacture.retail_branch_stock_requests r
SET
  dispatch_lines = (
    SELECT jsonb_agg(
      CASE
        WHEN elem->>'variantId' = '5149ddb0-6577-497f-8982-d0da0934367d' THEN
          elem
          || jsonb_build_object('dispatchQty', 100, 'depotDispatchQty', 100, 'factoryDispatchQty', 0)
        WHEN elem->>'variantId' = '7ac5d625-2efe-4fde-92ac-3282634d3e5c' THEN
          elem
          || jsonb_build_object('dispatchQty', 72, 'depotDispatchQty', 72, 'factoryDispatchQty', 0)
        WHEN elem->>'variantId' = '7126d6bb-ba48-49d1-8c74-74f322ef4ce1' THEN
          elem
          || jsonb_build_object('dispatchQty', 76, 'depotDispatchQty', 76, 'factoryDispatchQty', 0)
        ELSE elem
      END
      ORDER BY elem->>'productName'
    )
    FROM jsonb_array_elements(r.dispatch_lines::jsonb) AS elem
  ),
  notes = COALESCE(r.notes, '') || E'\n[2026-11-04] ST-2026-0010 qty corrected to match BSR-00009 (76/100/72) — depot ledger adjusted.',
  updated_at = NOW()
WHERE r.request_no = 'BSR-00009'
  AND r.tenant_id = (SELECT id FROM identity.tenants WHERE business_name = 'COF Naturals' AND deleted_at IS NULL LIMIT 1);

COMMIT;

\echo '=== AFTER ==='
SELECT st.transfer_no, tpv.sku, stl.quantity, stl.line_total
FROM manufacture.stock_transfer_lines stl
JOIN manufacture.stock_transfers st ON st.id = stl.transfer_id
JOIN catalog.tenant_product_variants tpv ON tpv.id = stl.tenant_product_variant_id
WHERE st.transfer_no = 'ST-2026-0010'
ORDER BY tpv.sku;

SELECT st.grand_total FROM manufacture.stock_transfers st WHERE st.transfer_no = 'ST-2026-0010';
