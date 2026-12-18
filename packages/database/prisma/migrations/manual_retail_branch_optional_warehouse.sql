-- Retail branch: warehouse optional (small outlets without dedicated godown)
ALTER TABLE manufacture.retail_branches
  ALTER COLUMN warehouse_id DROP NOT NULL;
