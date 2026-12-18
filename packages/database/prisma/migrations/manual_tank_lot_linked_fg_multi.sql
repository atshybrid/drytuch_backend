-- Multi finished-goods link per tank lot (Wild Honey × brands, etc.)
CREATE TABLE IF NOT EXISTS manufacture.tank_lot_linked_fg (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  tank_lot_id UUID NOT NULL REFERENCES manufacture.tank_lots(id) ON DELETE CASCADE,
  finished_product_id UUID NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tank_lot_id, finished_product_id)
);

CREATE INDEX IF NOT EXISTS idx_tank_lot_linked_fg_tenant_fg
  ON manufacture.tank_lot_linked_fg (tenant_id, finished_product_id);

-- Backfill single-link lots into junction table
INSERT INTO manufacture.tank_lot_linked_fg (tenant_id, tank_lot_id, finished_product_id)
SELECT tl.tenant_id, tl.id, tl.linked_finished_product_id
FROM manufacture.tank_lots tl
WHERE tl.linked_finished_product_id IS NOT NULL
ON CONFLICT (tank_lot_id, finished_product_id) DO NOTHING;
