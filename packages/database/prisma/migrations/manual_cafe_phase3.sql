-- CAFE_OFFICE Phase 3: delivery locations + order delivery tracking

CREATE TYPE cafe."CafeDeliveryStatus" AS ENUM ('NONE', 'PENDING', 'OUT_FOR_DELIVERY', 'DELIVERED');

CREATE TABLE cafe.cafe_delivery_locations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id UUID NOT NULL,
  name VARCHAR(100) NOT NULL,
  building VARCHAR(50),
  floor VARCHAR(20),
  sort_order INT NOT NULL DEFAULT 0,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX cafe_delivery_locations_tenant_active_idx ON cafe.cafe_delivery_locations (tenant_id, is_active);

ALTER TABLE cafe.cafe_orders
  ADD COLUMN delivery_location_id UUID REFERENCES cafe.cafe_delivery_locations(id),
  ADD COLUMN delivery_status cafe."CafeDeliveryStatus" NOT NULL DEFAULT 'NONE',
  ADD COLUMN delivered_at TIMESTAMPTZ;

CREATE INDEX cafe_orders_delivery_status_idx ON cafe.cafe_orders (tenant_id, delivery_status);
