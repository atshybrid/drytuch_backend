CREATE TYPE "cafe"."CafeCashSessionStatus" AS ENUM ('NOT_OPENED', 'OPEN', 'CLOSED_PENDING', 'APPROVED', 'REJECTED');

ALTER TABLE "cafe"."cafe_cash_sessions"
  ADD COLUMN IF NOT EXISTS "status" "cafe"."CafeCashSessionStatus" NOT NULL DEFAULT 'NOT_OPENED',
  ADD COLUMN IF NOT EXISTS "opened_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "opened_by" UUID,
  ADD COLUMN IF NOT EXISTS "closed_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "closed_by" UUID;

UPDATE "cafe"."cafe_cash_sessions"
SET "status" = 'OPEN'
WHERE "opening_cash" > 0 AND "opened_at" IS NULL;
