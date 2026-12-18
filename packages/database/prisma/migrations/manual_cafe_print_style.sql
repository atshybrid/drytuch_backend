-- Cafe print style setting
DO $$ BEGIN
  CREATE TYPE cafe."CafePrintStyle" AS ENUM ('KOT_AND_BILL', 'TOKEN_BILL_ONLY', 'MANUAL_KOT');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE cafe.cafe_settings
  ADD COLUMN IF NOT EXISTS print_style cafe."CafePrintStyle" NOT NULL DEFAULT 'KOT_AND_BILL';
