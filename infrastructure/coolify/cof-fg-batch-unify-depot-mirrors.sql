-- One FG batch per pack run: move stock onto the plant batch row (same id as packing run)
-- and zero depot mirror rows created by ensureDepotBatchesFromInboundTransfers.
-- Run after pg_dump backup. Set tenant slug.
-- Tenant: cof-naturals (COF Naturals)

BEGIN;

WITH t AS (
  SELECT id AS tenant_id FROM public.tenants WHERE slug = 'cof-naturals' LIMIT 1
),
pairs AS (
  SELECT
    p.id AS plant_id,
    m.id AS mirror_id,
    m.warehouse_id AS depot_warehouse_id,
    m.variant_id AS depot_variant_id,
    m.quantity_remaining AS depot_qty
  FROM manufacture.production_batches m
  JOIN manufacture.production_batches p
    ON p.tenant_id = m.tenant_id
   AND p.work_order_id = m.work_order_id
   AND p.id <> m.id
   AND m.batch_no LIKE p.batch_no || '#%'
  JOIN public.warehouses dw ON dw.id = m.warehouse_id AND dw.warehouse_kind = 'DEPOT'
  WHERE m.tenant_id = (SELECT tenant_id FROM t)
    AND m.quantity_remaining > 0
)
UPDATE manufacture.production_batches p
SET
  warehouse_id = pairs.depot_warehouse_id,
  quantity_remaining = pairs.depot_qty,
  variant_id = pairs.depot_variant_id
FROM pairs
WHERE p.id = pairs.plant_id;

WITH t AS (
  SELECT id AS tenant_id FROM public.tenants WHERE slug = 'cof-naturals' LIMIT 1
),
pairs AS (
  SELECT m.id AS mirror_id
  FROM manufacture.production_batches m
  JOIN manufacture.production_batches p
    ON p.tenant_id = m.tenant_id
   AND p.work_order_id = m.work_order_id
   AND p.id <> m.id
   AND m.batch_no LIKE p.batch_no || '#%'
  WHERE m.tenant_id = (SELECT tenant_id FROM t)
    AND m.batch_no LIKE '%#%'
)
UPDATE manufacture.production_batches m
SET quantity_remaining = 0
WHERE m.id IN (SELECT mirror_id FROM pairs);

COMMIT;
