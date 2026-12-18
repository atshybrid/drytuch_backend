-- After cofoods-manufacturing-reset-data.sql — keep ONLY company admin mobile.

DO $$
DECLARE
  tid UUID;
  owner_id UUID;
  kept INT;
  owner_mobile TEXT := '__ADMIN_MOBILE__';
BEGIN
  SELECT t.id INTO tid
  FROM identity.tenants t
  JOIN master.industries i ON i.id = t.industry_id
  WHERE t.deleted_at IS NULL
    AND i.code = 'MANUFACTURING'
    AND (
      t.id = '2ee13a0d-1512-4498-abc1-c98ce1c9e76c'::uuid
      OR t.business_name ILIKE '%vedic%hivery%'
      OR t.business_name ILIKE '%vedic hivery%'
    )
  ORDER BY CASE WHEN t.id = '2ee13a0d-1512-4498-abc1-c98ce1c9e76c'::uuid THEN 0 ELSE 1 END
  LIMIT 1;

  IF tid IS NULL THEN
    SELECT tenant_id INTO tid FROM manufacture.settings LIMIT 1;
  END IF;

  IF tid IS NULL THEN
    RAISE EXCEPTION 'Manufacturing tenant not found';
  END IF;

  SELECT u.id INTO owner_id
  FROM identity.users u
  WHERE u.tenant_id = tid
    AND u.deleted_at IS NULL
    AND (
      regexp_replace(COALESCE(u.mobile, ''), '\D', '', 'g') = owner_mobile
      OR regexp_replace(COALESCE(u.mobile, ''), '\D', '', 'g') LIKE '%' || owner_mobile
    )
  ORDER BY u.created_at ASC
  LIMIT 1;

  IF owner_id IS NULL THEN
    RAISE EXCEPTION 'Owner mobile % not found on tenant % — create owner before prune', owner_mobile, tid;
  END IF;

  PERFORM set_config('session_replication_role', 'replica', true);

  DELETE FROM identity.refresh_tokens
  WHERE user_id IN (SELECT id FROM identity.users WHERE tenant_id = tid)
    AND user_id <> owner_id;

  DELETE FROM identity.user_roles
  WHERE user_id IN (SELECT id FROM identity.users WHERE tenant_id = tid)
    AND user_id <> owner_id;

  DELETE FROM identity.users
  WHERE tenant_id = tid
    AND deleted_at IS NULL
    AND id <> owner_id;

  PERFORM set_config('session_replication_role', 'origin', true);

  SELECT count(*) INTO kept FROM identity.users WHERE tenant_id = tid AND deleted_at IS NULL;
  RAISE NOTICE 'Owner-only prune complete — active users on tenant: % (expected 1)', kept;
END $$;

SELECT u.mobile, u.email, u.first_name, r.code AS role_code
FROM identity.users u
LEFT JOIN identity.user_roles ur ON ur.user_id = u.id
LEFT JOIN identity.roles r ON r.id = ur.role_id
JOIN identity.tenants t ON t.id = u.tenant_id
JOIN master.industries i ON i.id = t.industry_id
WHERE u.deleted_at IS NULL
  AND i.code = 'MANUFACTURING'
  AND regexp_replace(COALESCE(u.mobile, ''), '\D', '', 'g') LIKE '%' || '__ADMIN_MOBILE__'
ORDER BY u.mobile;
