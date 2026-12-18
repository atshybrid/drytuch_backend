-- Purchase orders: GST buyer/seller legal entity + optional stock-request link (Prisma ManufacturePurchaseOrder)

ALTER TABLE manufacture.purchase_orders
  ADD COLUMN IF NOT EXISTS buyer_legal_entity_id UUID,
  ADD COLUMN IF NOT EXISTS seller_legal_entity_id UUID,
  ADD COLUMN IF NOT EXISTS source_stock_request_id UUID;

CREATE INDEX IF NOT EXISTS purchase_orders_tenant_buyer_legal_entity_idx
  ON manufacture.purchase_orders (tenant_id, buyer_legal_entity_id);

CREATE INDEX IF NOT EXISTS purchase_orders_tenant_seller_legal_entity_idx
  ON manufacture.purchase_orders (tenant_id, seller_legal_entity_id);

-- Backfill buyer from plant primary legal entity when warehouse maps to one entity
UPDATE manufacture.purchase_orders po
SET buyer_legal_entity_id = le.id
FROM identity.warehouses w
JOIN identity.legal_entities le ON le.tenant_id = w.tenant_id AND le.is_primary = true
WHERE po.warehouse_id = w.id
  AND po.buyer_legal_entity_id IS NULL
  AND w.tenant_id = po.tenant_id;
