-- MANUAL ONLY — do NOT run from deploy scripts.
-- Clears DaxinSpace workspace units/leases/billing and resets demo branding.
-- Usage (on server, only when you explicitly want a fresh demo):
--   psql -U postgres -d gumasta -f infrastructure/coolify/daxinspace-reset-sample.sql

DO $$
DECLARE
  tid UUID;
BEGIN
  SELECT tenant_id INTO tid
  FROM workspace.workspace_settings
  WHERE slug IN ('daxinspace', 'housefirst', 'rentworkspace')
     OR custom_domain IN ('daxinspace.com', 'housefirst.in', 'rentworkspace.amoghnya.in')
  ORDER BY CASE WHEN slug = 'daxinspace' THEN 0 ELSE 1 END
  LIMIT 1;

  IF tid IS NULL THEN
    RAISE NOTICE 'No workspace tenant found — skip cleanup';
    RETURN;
  END IF;

  DELETE FROM workspace.workspace_payments WHERE tenant_id = tid;
  DELETE FROM workspace.workspace_invoice_lines
  WHERE invoice_id IN (SELECT id FROM workspace.workspace_invoices WHERE tenant_id = tid);
  DELETE FROM workspace.workspace_invoices WHERE tenant_id = tid;
  DELETE FROM workspace.workspace_lease_documents WHERE tenant_id = tid;
  DELETE FROM workspace.workspace_leases WHERE tenant_id = tid;
  DELETE FROM workspace.workspace_lessees WHERE tenant_id = tid;
  DELETE FROM workspace.workspace_units WHERE tenant_id = tid;
  DELETE FROM workspace.workspace_buildings WHERE tenant_id = tid;

  UPDATE workspace.workspace_settings SET
    slug = 'daxinspace',
    custom_domain = 'daxinspace.com',
    property_name = 'DaxinSpace',
    tagline = 'Premium office spaces · SFT billing · GST invoices',
    description = 'Grade-A coworking and private office lease in Hyderabad — transparent SFT rent, CAM, power & GST invoices.',
    phone = '7997991040',
    email = 'admin@daxinspace.com',
    city = 'Hyderabad',
    state = 'Telangana',
    primary_color = '#072962',
    accent_color = '#D4AF37'
  WHERE tenant_id = tid;

  UPDATE identity.tenants SET
    business_name = 'DaxinSpace',
    mobile = '7997991040',
    email = 'admin@daxinspace.com'
  WHERE id = tid;

  UPDATE identity.users SET
    first_name = 'Daxin',
    last_name = 'Admin',
    mobile = '7997991040'
  WHERE tenant_id = tid AND user_type = 'TENANT';

  RAISE NOTICE 'DaxinSpace reset complete for tenant %', tid;
END $$;
