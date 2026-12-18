-- Salon rooms, visits, coupons, billing links, print settings
-- Run: psql $DATABASE_URL -f packages/database/prisma/migrations/manual_salon_rooms_visits_coupons.sql

CREATE TYPE salon."SalonRoomStatus" AS ENUM ('AVAILABLE', 'OCCUPIED', 'CLEANING');
CREATE TYPE salon."SalonVisitStatus" AS ENUM ('OPEN', 'IN_SERVICE', 'CLOSED', 'BILLED');
CREATE TYPE salon."SalonVisitServiceStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'DONE');
CREATE TYPE salon."SalonCouponType" AS ENUM ('FLAT', 'PERCENT');

ALTER TABLE salon.salon_settings
  ADD COLUMN IF NOT EXISTS auto_print_after_bill BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS auto_whatsapp_after_bill BOOLEAN NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS salon.salon_rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  name VARCHAR(100) NOT NULL,
  code VARCHAR(20) NOT NULL,
  sort_order INT NOT NULL DEFAULT 0,
  status salon."SalonRoomStatus" NOT NULL DEFAULT 'AVAILABLE',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);
CREATE INDEX IF NOT EXISTS salon_rooms_tenant_status_idx ON salon.salon_rooms (tenant_id, status);

CREATE TABLE IF NOT EXISTS salon.salon_visits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  client_id UUID NOT NULL REFERENCES salon.salon_clients(id),
  room_id UUID NOT NULL REFERENCES salon.salon_rooms(id),
  status salon."SalonVisitStatus" NOT NULL DEFAULT 'OPEN',
  opened_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  closed_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS salon_visits_tenant_status_idx ON salon.salon_visits (tenant_id, status);
CREATE INDEX IF NOT EXISTS salon_visits_room_idx ON salon.salon_visits (room_id);
CREATE INDEX IF NOT EXISTS salon_visits_client_idx ON salon.salon_visits (client_id);

CREATE TABLE IF NOT EXISTS salon.salon_visit_services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  visit_id UUID NOT NULL REFERENCES salon.salon_visits(id) ON DELETE CASCADE,
  service_id UUID NOT NULL REFERENCES salon.salon_services(id),
  staff_id UUID REFERENCES salon.salon_staff(id),
  status salon."SalonVisitServiceStatus" NOT NULL DEFAULT 'PENDING',
  started_at TIMESTAMPTZ,
  ended_at TIMESTAMPTZ,
  duration_mins INT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS salon_visit_services_visit_idx ON salon.salon_visit_services (visit_id);

CREATE TABLE IF NOT EXISTS salon.salon_coupons (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  code VARCHAR(40) NOT NULL,
  name VARCHAR(150) NOT NULL,
  type salon."SalonCouponType" NOT NULL,
  value DECIMAL(12,2) NOT NULL,
  min_bill DECIMAL(12,2) NOT NULL DEFAULT 0,
  max_discount DECIMAL(12,2),
  valid_from TIMESTAMPTZ,
  valid_to TIMESTAMPTZ,
  usage_limit INT,
  used_count INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, code)
);
CREATE INDEX IF NOT EXISTS salon_coupons_tenant_active_idx ON salon.salon_coupons (tenant_id, is_active);

ALTER TABLE salon.salon_invoices
  ADD COLUMN IF NOT EXISTS visit_id UUID REFERENCES salon.salon_visits(id),
  ADD COLUMN IF NOT EXISTS membership_id UUID REFERENCES salon.salon_memberships(id),
  ADD COLUMN IF NOT EXISTS coupon_id UUID REFERENCES salon.salon_coupons(id),
  ADD COLUMN IF NOT EXISTS coupon_code VARCHAR(40);
