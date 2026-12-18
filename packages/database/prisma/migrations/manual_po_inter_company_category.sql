-- Inter-company PO from branch stock request approve (child GST unit buys from plant)

DO $$ BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_enum e
    JOIN pg_type t ON e.enumtypid = t.oid
    JOIN pg_namespace n ON t.typnamespace = n.oid
    WHERE n.nspname = 'manufacture'
      AND t.typname = 'ManufacturePoCategory'
      AND e.enumlabel = 'INTER_COMPANY'
  ) THEN
    ALTER TYPE manufacture."ManufacturePoCategory" ADD VALUE 'INTER_COMPANY';
  END IF;
END $$;
