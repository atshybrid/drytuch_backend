ALTER TABLE manufacture.variant_case_packs
  ADD COLUMN IF NOT EXISTS label_prefix VARCHAR(60);
