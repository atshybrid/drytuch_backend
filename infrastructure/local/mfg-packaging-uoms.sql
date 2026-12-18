-- GST / packaging UOM codes for manufacturing (safe upsert)
INSERT INTO master.unit_of_measures (id, code, name, symbol, type, is_active, created_at, updated_at)
VALUES
  (gen_random_uuid(), 'NOS', 'Numbers', 'nos', 'COUNT', true, NOW(), NOW()),
  (gen_random_uuid(), 'UNT', 'Units', 'unt', 'COUNT', true, NOW(), NOW()),
  (gen_random_uuid(), 'BTL', 'Bottle', 'btl', 'COUNT', true, NOW(), NOW()),
  (gen_random_uuid(), 'JAR', 'Jar', 'jar', 'COUNT', true, NOW(), NOW()),
  (gen_random_uuid(), 'PAC', 'Packet', 'pkt', 'COUNT', true, NOW(), NOW()),
  (gen_random_uuid(), 'PKT', 'Packet (alt)', 'pkt', 'COUNT', true, NOW(), NOW()),
  (gen_random_uuid(), 'CAN', 'Can', 'can', 'COUNT', true, NOW(), NOW())
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  symbol = EXCLUDED.symbol,
  type = EXCLUDED.type,
  is_active = true,
  updated_at = NOW();
