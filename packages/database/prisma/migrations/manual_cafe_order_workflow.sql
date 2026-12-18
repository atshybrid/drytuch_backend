-- Cafe order workflow: STANDARD (multi-phase) vs SIMPLE (KOT → ready → complete)
DO $$ BEGIN
  CREATE TYPE cafe."CafeOrderWorkflow" AS ENUM ('STANDARD', 'SIMPLE');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE cafe.cafe_settings
  ADD COLUMN IF NOT EXISTS order_workflow cafe."CafeOrderWorkflow" NOT NULL DEFAULT 'STANDARD';
