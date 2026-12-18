-- Branch stock request receive + damage on receipt

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON e.enumtypid = t.oid
    JOIN pg_namespace n ON t.typnamespace = n.oid
    WHERE n.nspname = 'manufacture'
      AND t.typname = 'ManufactureRetailStockRequestStatus'
      AND e.enumlabel = 'RECEIVED'
  ) THEN
    ALTER TYPE manufacture."ManufactureRetailStockRequestStatus" ADD VALUE 'RECEIVED';
  END IF;
END $$;

ALTER TABLE manufacture.retail_branch_stock_requests
  ADD COLUMN IF NOT EXISTS received_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS received_by UUID,
  ADD COLUMN IF NOT EXISTS receive_receipt JSONB,
  ADD COLUMN IF NOT EXISTS dispatch_lines JSONB;
