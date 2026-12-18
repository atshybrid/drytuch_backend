-- Phase 2: uncleared cash + manager receive (run against cafe schema)
ALTER TYPE "cafe"."CafeTreasuryAccount" ADD VALUE IF NOT EXISTS 'UNCLEARED';

ALTER TYPE "cafe"."CafeTreasuryEntryType" ADD VALUE IF NOT EXISTS 'COUNTER_HANDOVER_TO_UNCLEARED';
ALTER TYPE "cafe"."CafeTreasuryEntryType" ADD VALUE IF NOT EXISTS 'UNCLEARED_TO_CASH';

ALTER TABLE "cafe"."cafe_cash_handovers"
  ADD COLUMN IF NOT EXISTS "uncleared_posted_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "received_cash" DECIMAL(14,2),
  ADD COLUMN IF NOT EXISTS "received_by" UUID,
  ADD COLUMN IF NOT EXISTS "received_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "receive_notes" TEXT;
