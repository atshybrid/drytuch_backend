-- Link company bank accounts to a GST legal entity (child company separation)

ALTER TABLE manufacture.treasury_bank_accounts
  ADD COLUMN IF NOT EXISTS legal_entity_id UUID;

CREATE INDEX IF NOT EXISTS treasury_bank_accounts_tenant_legal_entity_idx
  ON manufacture.treasury_bank_accounts (tenant_id, legal_entity_id);

-- Backfill from auto-provisioned label: "{legalName} — Company bank"
UPDATE manufacture.treasury_bank_accounts t
SET legal_entity_id = le.id
FROM identity.legal_entities le
WHERE t.tenant_id = le.tenant_id
  AND t.legal_entity_id IS NULL
  AND t.label = (le.legal_name || ' — Company bank');

-- Primary entity: assign orphan placeholder banks when only one row per tenant label pattern
UPDATE manufacture.treasury_bank_accounts t
SET legal_entity_id = le.id
FROM identity.legal_entities le
WHERE t.tenant_id = le.tenant_id
  AND t.legal_entity_id IS NULL
  AND le.is_primary = true
  AND NOT EXISTS (
    SELECT 1 FROM manufacture.treasury_bank_accounts t2
    WHERE t2.tenant_id = t.tenant_id AND t2.legal_entity_id = le.id
  );
