-- Hospitality venue profile: cafe / hotel / tiffin + scale

DO $$ BEGIN
  CREATE TYPE cafe."CafeVenueType" AS ENUM ('CAFE', 'HOTEL', 'TIFFIN_CENTER');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE cafe."CafeVenueScale" AS ENUM ('SMALL', 'MEDIUM', 'LARGE');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE cafe.cafe_settings
  ADD COLUMN IF NOT EXISTS venue_type cafe."CafeVenueType" NOT NULL DEFAULT 'CAFE';

ALTER TABLE cafe.cafe_settings
  ADD COLUMN IF NOT EXISTS venue_scale cafe."CafeVenueScale" NOT NULL DEFAULT 'SMALL';

UPDATE master.industries
SET
  name = 'Hospitality · Cafe / Hotel / Tiffin',
  description = 'Token billing, KOT, meal passes — cafe, hotel kitchen, or tiffin center (small / medium / large)'
WHERE code = 'CAFE_OFFICE' AND deleted_at IS NULL;
