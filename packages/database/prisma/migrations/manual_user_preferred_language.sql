-- User voice / app language preference (te | hi | en)
ALTER TABLE identity.users
  ADD COLUMN IF NOT EXISTS preferred_language VARCHAR(10);
