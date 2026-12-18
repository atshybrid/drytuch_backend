-- White-label host routing (web middleware). Additive + idempotent; safe to re-run.
CREATE TABLE IF NOT EXISTS master.host_routes (
  host        VARCHAR(255) PRIMARY KEY,
  kind        VARCHAR(20)  NOT NULL CHECK (kind IN ('REDIRECT', 'HOME_PATH', 'MFG_ONLY')),
  target      VARCHAR(500),
  tenant_id   UUID,
  is_active   BOOLEAN      NOT NULL DEFAULT TRUE,
  note        VARCHAR(255),
  created_at  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS host_routes_kind_idx ON master.host_routes (kind);

-- Seed: values previously hardcoded in apps/web/src/middleware.ts. Existing rows are left untouched.
INSERT INTO master.host_routes (host, kind, target, note, created_at, updated_at)
SELECT v.host, v.kind, v.target, v.note, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP FROM (VALUES
  ('www.amragrofoods.com',      'REDIRECT',  'amragrofoods.com', 'www → apex'),
  ('www.nishcrafts.in',         'REDIRECT',  'nishcrafts.in',    'www → apex'),
  ('www.daxinspace.com',        'REDIRECT',  'daxinspace.com',   'www → apex'),
  ('www.drytuch.com',           'REDIRECT',  'drytuch.com',      'www → apex'),
  ('nishcrafts.amoghnya.in',    'REDIRECT',  'nishcrafts.in',    'legacy demo host'),
  ('housefirst.in',             'REDIRECT',  'daxinspace.com',   'legacy domain'),
  ('www.housefirst.in',         'REDIRECT',  'daxinspace.com',   'legacy domain'),
  ('rentworkspace.amoghnya.in', 'REDIRECT',  'daxinspace.com',   'legacy demo host'),
  ('spa.amoghnya.in',           'HOME_PATH', '/book/glowspa',    'salon demo'),
  ('cafe.amoghnya.in',          'HOME_PATH', '/cafe/login',      'cafe demo'),
  ('daxinspace.com',            'HOME_PATH', '/rent/daxinspace', 'workspace home'),
  ('cofoods.amoghnya.in',       'MFG_ONLY',  NULL,               'Vedic Hivery manufacturing ERP')
) AS v(host, kind, target, note)
ON CONFLICT (host) DO NOTHING;
