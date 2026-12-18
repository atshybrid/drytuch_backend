-- COF / any tenant: raw honey (RM can) stock still shows full QC weight after cans poured to tanks.
-- Root cause: pourCanToTank did not post PRODUCTION_OUT before code fix.
--
-- Run on production ONLY after backup. Set tenant slug below.
-- Does NOT insert ledger rows — syncs raw_lots.quantity_remaining and stock_balances from pour history.

\set tenant_slug 'cof-naturals'

BEGIN;

WITH t AS (
  SELECT id AS tenant_id FROM public.tenants WHERE slug = :'tenant_slug' LIMIT 1
),
poured_by_lot AS (
  SELECT
    c.raw_lot_id,
    SUM(fe.honey_kg)::numeric AS poured_kg
  FROM manufacture.honey_cans c
  JOIN manufacture.tank_fill_entries fe ON fe.can_id = c.id AND fe.tenant_id = c.tenant_id
  WHERE c.tenant_id = (SELECT tenant_id FROM t)
    AND c.processing_status = 'EMPTIED'
    AND c.raw_lot_id IS NOT NULL
  GROUP BY c.raw_lot_id
),
lot_fix AS (
  UPDATE manufacture.raw_lots rl
  SET quantity_remaining = GREATEST(
    0,
    rl.quantity_received - COALESCE(p.poured_kg, 0)
  )
  FROM poured_by_lot p
  WHERE rl.id = p.raw_lot_id
    AND rl.tenant_id = (SELECT tenant_id FROM t)
  RETURNING rl.variant_id, rl.warehouse_id, rl.quantity_remaining
),
variant_wh AS (
  SELECT
    rl.variant_id,
    rl.warehouse_id,
    SUM(rl.quantity_remaining)::numeric AS qty
  FROM manufacture.raw_lots rl
  WHERE rl.tenant_id = (SELECT tenant_id FROM t)
    AND rl.status = 'AVAILABLE'
  GROUP BY rl.variant_id, rl.warehouse_id
)
UPDATE public.stock_balances sb
SET quantity_on_hand = v.qty,
    updated_at = NOW()
FROM variant_wh v
WHERE sb.tenant_id = (SELECT tenant_id FROM t)
  AND sb.warehouse_id = v.warehouse_id
  AND sb.tenant_product_variant_id = v.variant_id;

-- Optional: show RM can balance after fix
SELECT
  tp.name,
  sb.quantity_on_hand,
  w.name AS warehouse
FROM public.stock_balances sb
JOIN public.tenant_product_variants v ON v.id = sb.tenant_product_variant_id
JOIN public.tenant_products tp ON tp.id = v.tenant_product_id
JOIN public.warehouses w ON w.id = sb.warehouse_id
WHERE sb.tenant_id = (SELECT tenant_id FROM t)
  AND tp.sku ILIKE '%RMCAN%'
ORDER BY tp.name;

COMMIT;
