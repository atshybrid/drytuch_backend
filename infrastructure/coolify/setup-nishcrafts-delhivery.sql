-- Nish Crafts Delhivery pickup + settings (idempotent)
-- Run on production: docker compose exec -T gumasta-db psql -U gumasta -d gumasta -f - < setup-nishcrafts-delhivery.sql

DO $$
DECLARE
  tid UUID;
BEGIN
  SELECT t.id INTO tid
  FROM identity.tenants t
  JOIN ecommerce.store_settings s ON s.tenant_id = t.id
  WHERE s.custom_domain IN ('nishcrafts.in', 'www.nishcrafts.in')
     OR s.store_slug = 'nishcrafts'
  LIMIT 1;

  IF tid IS NULL THEN
    RAISE EXCEPTION 'Nish Crafts tenant not found';
  END IF;

  UPDATE ecommerce.store_settings
  SET
    delhivery_enabled = true,
    delhivery_mode = 'PRODUCTION',
    delhivery_client_name = COALESCE(NULLIF(TRIM(delhivery_client_name), ''), 'Nish Crafts'),
    updated_at = NOW()
  WHERE tenant_id = tid;

  INSERT INTO ecommerce.store_pickup_locations (
    id,
    tenant_id,
    name,
    phone,
    address,
    city,
    state,
    pincode,
    country,
    contact_person,
    is_default,
    active,
    delhivery_synced,
    delhivery_raw,
    created_at,
    updated_at
  )
  VALUES (
    gen_random_uuid(),
    tid,
    'Nish Crafts',
    '9182859932',
    'D1, RK Residency, Tanasha Nagar, Pokalwada',
    'Hyderabad',
    'Telangana',
    '500089',
    'India',
    'Rachana Reddy',
    true,
    true,
    true,
    '{"source":"existing_in_delhivery","facility":"Nish Crafts"}'::jsonb,
    NOW(),
    NOW()
  )
  ON CONFLICT (tenant_id, name) DO UPDATE SET
    phone = EXCLUDED.phone,
    address = EXCLUDED.address,
    city = EXCLUDED.city,
    state = EXCLUDED.state,
    pincode = EXCLUDED.pincode,
    contact_person = EXCLUDED.contact_person,
    is_default = true,
    active = true,
    delhivery_synced = true,
    delhivery_raw = EXCLUDED.delhivery_raw,
    updated_at = NOW();

  UPDATE ecommerce.store_pickup_locations
  SET is_default = false, updated_at = NOW()
  WHERE tenant_id = tid AND name <> 'Nish Crafts';

  RAISE NOTICE 'Nish Crafts Delhivery setup OK for tenant %', tid;
END $$;

SELECT
  s.store_slug,
  s.custom_domain,
  s.delhivery_enabled,
  s.delhivery_mode,
  s.delhivery_client_name,
  CASE WHEN s.delhivery_api_token IS NOT NULL AND length(s.delhivery_api_token) > 8
       THEN 'token_set' ELSE 'token_missing' END AS token_status,
  l.name AS pickup_name,
  l.pincode,
  l.is_default,
  l.delhivery_synced
FROM ecommerce.store_settings s
LEFT JOIN ecommerce.store_pickup_locations l
  ON l.tenant_id = s.tenant_id AND l.is_default = true
WHERE s.store_slug = 'nishcrafts' OR s.custom_domain = 'nishcrafts.in';
