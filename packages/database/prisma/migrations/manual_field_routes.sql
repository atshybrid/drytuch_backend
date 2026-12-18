-- Field sales routes (ordered shop beats per rep)
-- Run: psql "$DATABASE_URL" -f packages/database/prisma/migrations/manual_field_routes.sql

CREATE TABLE IF NOT EXISTS manufacture.field_routes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  code VARCHAR(30) NOT NULL,
  name VARCHAR(150) NOT NULL,
  legal_entity_id UUID,
  description TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID,
  UNIQUE (tenant_id, code)
);

CREATE INDEX IF NOT EXISTS field_routes_tenant_active ON manufacture.field_routes (tenant_id, is_active);

CREATE TABLE IF NOT EXISTS manufacture.field_route_stops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  route_id UUID NOT NULL REFERENCES manufacture.field_routes(id) ON DELETE CASCADE,
  work_site_id UUID NOT NULL REFERENCES manufacture.work_sites(id) ON DELETE CASCADE,
  sort_order INT NOT NULL DEFAULT 0,
  notes VARCHAR(200),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (route_id, work_site_id)
);

CREATE INDEX IF NOT EXISTS field_route_stops_route ON manufacture.field_route_stops (tenant_id, route_id, sort_order);

CREATE TABLE IF NOT EXISTS manufacture.field_route_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  route_id UUID NOT NULL REFERENCES manufacture.field_routes(id) ON DELETE CASCADE,
  employee_id UUID NOT NULL REFERENCES manufacture.employees(id) ON DELETE CASCADE,
  active_from DATE NOT NULL DEFAULT CURRENT_DATE,
  active_to DATE,
  schedule_days VARCHAR(40),
  is_primary BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_by UUID,
  UNIQUE (tenant_id, route_id, employee_id)
);

CREATE INDEX IF NOT EXISTS field_route_assignments_employee ON manufacture.field_route_assignments (tenant_id, employee_id);
