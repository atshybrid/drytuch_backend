-- Free local face match: store enrollment image fingerprint (no cloud API)

ALTER TABLE manufacture.employee_face_enrollments
  ADD COLUMN IF NOT EXISTS descriptor_json JSONB;
