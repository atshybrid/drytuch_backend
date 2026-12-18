-- Link field visit GPS shops to CRM dealer / distributor parties (optional).
ALTER TABLE manufacture.work_sites
  ADD COLUMN IF NOT EXISTS business_partner_id UUID;

CREATE INDEX IF NOT EXISTS work_sites_business_partner_id_idx
  ON manufacture.work_sites (business_partner_id);
