-- Per legal-entity / business-unit financial tagging for group companies

ALTER TABLE manufacture.supply_bills
  ADD COLUMN IF NOT EXISTS legal_entity_id UUID,
  ADD COLUMN IF NOT EXISTS business_unit_id UUID;

CREATE INDEX IF NOT EXISTS supply_bills_tenant_legal_entity_idx
  ON manufacture.supply_bills (tenant_id, legal_entity_id);

CREATE INDEX IF NOT EXISTS supply_bills_tenant_business_unit_idx
  ON manufacture.supply_bills (tenant_id, business_unit_id);

ALTER TABLE manufacture.partner_ledger_entries
  ADD COLUMN IF NOT EXISTS legal_entity_id UUID,
  ADD COLUMN IF NOT EXISTS business_unit_id UUID;

CREATE INDEX IF NOT EXISTS partner_ledger_tenant_legal_entity_idx
  ON manufacture.partner_ledger_entries (tenant_id, legal_entity_id, partner_id);

ALTER TABLE manufacture.cash_book_entries
  ADD COLUMN IF NOT EXISTS legal_entity_id UUID,
  ADD COLUMN IF NOT EXISTS business_unit_id UUID,
  ADD COLUMN IF NOT EXISTS retail_branch_id UUID;

CREATE INDEX IF NOT EXISTS cash_book_tenant_legal_entity_idx
  ON manufacture.cash_book_entries (tenant_id, legal_entity_id);

ALTER TABLE manufacture.expenses
  ADD COLUMN IF NOT EXISTS legal_entity_id UUID,
  ADD COLUMN IF NOT EXISTS business_unit_id UUID;

CREATE INDEX IF NOT EXISTS expenses_tenant_legal_entity_idx
  ON manufacture.expenses (tenant_id, legal_entity_id);

ALTER TABLE manufacture.stock_transfers
  ADD COLUMN IF NOT EXISTS source_legal_entity_id UUID,
  ADD COLUMN IF NOT EXISTS dest_legal_entity_id UUID,
  ADD COLUMN IF NOT EXISTS source_business_unit_id UUID,
  ADD COLUMN IF NOT EXISTS dest_business_unit_id UUID;

CREATE INDEX IF NOT EXISTS stock_transfers_source_legal_entity_idx
  ON manufacture.stock_transfers (tenant_id, source_legal_entity_id);

CREATE INDEX IF NOT EXISTS stock_transfers_dest_legal_entity_idx
  ON manufacture.stock_transfers (tenant_id, dest_legal_entity_id);

-- Backfill legal entity / business unit from warehouse on existing rows
UPDATE manufacture.supply_bills sb
SET
  legal_entity_id = COALESCE(sb.legal_entity_id, w.legal_entity_id, b.legal_entity_id),
  business_unit_id = COALESCE(sb.business_unit_id, w.business_unit_id)
FROM identity.warehouses w
LEFT JOIN identity.branches b ON b.id = w.branch_id
WHERE sb.warehouse_id = w.id
  AND (sb.legal_entity_id IS NULL OR sb.business_unit_id IS NULL);

UPDATE manufacture.partner_ledger_entries ple
SET
  legal_entity_id = COALESCE(ple.legal_entity_id, sb.legal_entity_id),
  business_unit_id = COALESCE(ple.business_unit_id, sb.business_unit_id)
FROM manufacture.supply_bills sb
WHERE ple.ref_id = sb.id
  AND ple.ref_type IN ('SUPPLY_BILL', 'SUPPLY_BILL_PAYMENT')
  AND (ple.legal_entity_id IS NULL OR ple.business_unit_id IS NULL);

UPDATE manufacture.stock_transfers st
SET
  source_legal_entity_id = COALESCE(st.source_legal_entity_id, fw.legal_entity_id, fb.legal_entity_id),
  dest_legal_entity_id = COALESCE(st.dest_legal_entity_id, tw.legal_entity_id, tb.legal_entity_id),
  source_business_unit_id = COALESCE(st.source_business_unit_id, fw.business_unit_id),
  dest_business_unit_id = COALESCE(st.dest_business_unit_id, tw.business_unit_id)
FROM identity.warehouses fw
CROSS JOIN identity.warehouses tw
LEFT JOIN identity.branches fb ON fb.id = fw.branch_id
LEFT JOIN identity.branches tb ON tb.id = tw.branch_id
WHERE st.from_warehouse_id = fw.id
  AND st.to_warehouse_id = tw.id
  AND (st.source_legal_entity_id IS NULL OR st.dest_legal_entity_id IS NULL);
