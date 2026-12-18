-- Link tank lots to finished goods + source raw product (can → tank → packing)
ALTER TABLE manufacture.tank_lots
  ADD COLUMN IF NOT EXISTS source_product_id UUID,
  ADD COLUMN IF NOT EXISTS linked_finished_product_id UUID;

CREATE INDEX IF NOT EXISTS idx_tank_lots_linked_fg
  ON manufacture.tank_lots (tenant_id, linked_finished_product_id)
  WHERE linked_finished_product_id IS NOT NULL;
