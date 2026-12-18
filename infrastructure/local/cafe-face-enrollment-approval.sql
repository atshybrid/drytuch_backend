-- Additive: cafe staff face approval queue (admin only on mobile).
-- Safe to run multiple times.

DO $$ BEGIN
  CREATE TYPE cafe."CafeFaceEnrollmentStatus" AS ENUM ('NONE', 'PENDING', 'APPROVED', 'REJECTED');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

ALTER TABLE cafe.cafe_staff
  ADD COLUMN IF NOT EXISTS face_enrollment_status cafe."CafeFaceEnrollmentStatus" NOT NULL DEFAULT 'NONE',
  ADD COLUMN IF NOT EXISTS face_pending_photo_url VARCHAR(500),
  ADD COLUMN IF NOT EXISTS face_pending_descriptor_json JSONB,
  ADD COLUMN IF NOT EXISTS face_submitted_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS face_reviewed_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS face_reviewed_by_user_id UUID;

UPDATE cafe.cafe_staff
SET face_enrollment_status = 'APPROVED'
WHERE face_enrollment_status = 'NONE'
  AND photo_url IS NOT NULL
  AND face_descriptor_json IS NOT NULL;
