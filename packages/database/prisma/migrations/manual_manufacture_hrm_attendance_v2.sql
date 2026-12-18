-- HRM Attendance v2: punches, face enrollment, devices, corrections, flags, work sites, rosters

DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureAttendancePunchSource" AS ENUM ('KIOSK', 'MOBILE', 'WEB', 'QR', 'ADMIN');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureAttendancePunchType" AS ENUM ('CHECK_IN', 'CHECK_OUT', 'VISIT', 'BREAK_START', 'BREAK_END');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureFaceEnrollmentStatus" AS ENUM ('PENDING', 'ACTIVE', 'REJECTED', 'REVOKED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureAttendanceCorrectionStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureAttendanceFlagSeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE manufacture."ManufactureWorkSiteType" AS ENUM ('FACTORY', 'STALL', 'EVENT', 'WAREHOUSE', 'OFFICE');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS manufacture.work_sites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  code VARCHAR(30) NOT NULL,
  name VARCHAR(150) NOT NULL,
  site_type manufacture."ManufactureWorkSiteType" NOT NULL,
  latitude DECIMAL(10,7),
  longitude DECIMAL(10,7),
  geofence_radius_m INT,
  address VARCHAR(300),
  active_from DATE,
  active_to DATE,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);

CREATE TABLE IF NOT EXISTS manufacture.attendance_punches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  employee_id UUID NOT NULL REFERENCES manufacture.employees(id) ON DELETE CASCADE,
  work_site_id UUID REFERENCES manufacture.work_sites(id),
  partner_id UUID,
  punch_type manufacture."ManufactureAttendancePunchType" NOT NULL,
  punch_source manufacture."ManufactureAttendancePunchSource" NOT NULL DEFAULT 'MOBILE',
  punched_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  latitude DECIMAL(10,7),
  longitude DECIMAL(10,7),
  accuracy_m DECIMAL(8,2),
  photo_url VARCHAR(500),
  device_id VARCHAR(120),
  confidence_score DECIMAL(5,4),
  liveness_score DECIMAL(5,4),
  visit_note VARCHAR(200),
  client_event_id VARCHAR(80),
  is_offline_sync BOOLEAN NOT NULL DEFAULT false,
  created_by UUID,
  UNIQUE (tenant_id, client_event_id)
);

CREATE INDEX IF NOT EXISTS attendance_punches_tenant_employee_punched_idx
  ON manufacture.attendance_punches (tenant_id, employee_id, punched_at DESC);

CREATE TABLE IF NOT EXISTS manufacture.employee_face_enrollments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  employee_id UUID NOT NULL REFERENCES manufacture.employees(id) ON DELETE CASCADE,
  photo_url VARCHAR(500) NOT NULL,
  provider_ref VARCHAR(120),
  status manufacture."ManufactureFaceEnrollmentStatus" NOT NULL DEFAULT 'PENDING',
  enrolled_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID
);

CREATE INDEX IF NOT EXISTS employee_face_enrollments_tenant_employee_idx
  ON manufacture.employee_face_enrollments (tenant_id, employee_id, status);

CREATE TABLE IF NOT EXISTS manufacture.employee_devices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  employee_id UUID NOT NULL REFERENCES manufacture.employees(id) ON DELETE CASCADE,
  device_key VARCHAR(120) NOT NULL,
  platform VARCHAR(40),
  label VARCHAR(80),
  bound_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_seen_at TIMESTAMPTZ,
  revoked_at TIMESTAMPTZ,
  created_by UUID,
  UNIQUE (tenant_id, device_key)
);

CREATE TABLE IF NOT EXISTS manufacture.attendance_corrections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  employee_id UUID NOT NULL REFERENCES manufacture.employees(id) ON DELETE CASCADE,
  work_date DATE NOT NULL,
  status manufacture."ManufactureAttendanceCorrectionStatus" NOT NULL DEFAULT 'PENDING',
  reason VARCHAR(500) NOT NULL,
  proposed_status VARCHAR(30),
  proposed_check_in TIMESTAMPTZ,
  proposed_check_out TIMESTAMPTZ,
  reviewed_by UUID,
  reviewed_at TIMESTAMPTZ,
  review_note VARCHAR(300),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID
);

CREATE INDEX IF NOT EXISTS attendance_corrections_tenant_status_idx
  ON manufacture.attendance_corrections (tenant_id, status);

CREATE TABLE IF NOT EXISTS manufacture.attendance_flags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  employee_id UUID NOT NULL REFERENCES manufacture.employees(id) ON DELETE CASCADE,
  punch_id UUID REFERENCES manufacture.attendance_punches(id),
  flag_type VARCHAR(60) NOT NULL,
  severity manufacture."ManufactureAttendanceFlagSeverity" NOT NULL DEFAULT 'MEDIUM',
  message VARCHAR(500) NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}',
  reviewed BOOLEAN NOT NULL DEFAULT false,
  reviewed_by UUID,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS attendance_flags_tenant_reviewed_idx
  ON manufacture.attendance_flags (tenant_id, reviewed, created_at DESC);

CREATE TABLE IF NOT EXISTS manufacture.work_site_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  work_site_id UUID NOT NULL REFERENCES manufacture.work_sites(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES manufacture.employees(id) ON DELETE CASCADE,
  from_date DATE NOT NULL,
  to_date DATE,
  is_primary BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS work_site_assignments_tenant_employee_idx
  ON manufacture.work_site_assignments (tenant_id, employee_id, from_date);

CREATE TABLE IF NOT EXISTS manufacture.shift_roster_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  employee_id UUID NOT NULL REFERENCES manufacture.employees(id) ON DELETE CASCADE,
  shift_id UUID NOT NULL REFERENCES manufacture.shifts(id),
  work_site_id UUID REFERENCES manufacture.work_sites(id),
  work_date DATE NOT NULL,
  notes VARCHAR(200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID,
  UNIQUE (employee_id, work_date)
);

CREATE INDEX IF NOT EXISTS shift_roster_assignments_tenant_date_idx
  ON manufacture.shift_roster_assignments (tenant_id, work_date);
