-- Set Cofoods manufacturing company admin mobile + MPIN before owner-only prune.
-- Placeholders replaced by scripts/cofoods-prod-wipe-keep-admin.sh:
--   __ADMIN_MOBILE__  (digits only, e.g. 6305919042)
--   __MPIN_HASH__     (bcrypt hash for 4-digit MPIN)

DO $$
DECLARE
  tid UUID;
  admin_mobile TEXT := '__ADMIN_MOBILE__';
  v_mpin_hash TEXT := '__MPIN_HASH__';
  owner_role_id UUID;
  keeper_id UUID;
  dup_id UUID;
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

  SELECT r.id INTO owner_role_id
  FROM identity.roles r
  WHERE r.tenant_id = tid
    AND r.code IN ('MFG_OWNER', 'TENANT_ADMIN')
    AND r.deleted_at IS NULL
  ORDER BY CASE WHEN r.code = 'MFG_OWNER' THEN 0 ELSE 1 END
  LIMIT 1;

  IF owner_role_id IS NULL THEN
    RAISE EXCEPTION 'MFG_OWNER / TENANT_ADMIN role not found on tenant %', tid;
  END IF;

  SELECT u.id INTO keeper_id
  FROM identity.users u
  WHERE u.tenant_id = tid
    AND u.deleted_at IS NULL
    AND regexp_replace(COALESCE(u.mobile, ''), '\D', '', 'g') = admin_mobile
  LIMIT 1;

  IF keeper_id IS NULL THEN
    SELECT u.id INTO keeper_id
    FROM identity.users u
    JOIN identity.user_roles ur ON ur.user_id = u.id
    WHERE u.tenant_id = tid
      AND u.deleted_at IS NULL
      AND ur.role_id = owner_role_id
    ORDER BY u.created_at ASC
    LIMIT 1;
  END IF;

  IF keeper_id IS NULL THEN
    SELECT u.id INTO keeper_id
    FROM identity.users u
    WHERE u.tenant_id = tid AND u.deleted_at IS NULL
    ORDER BY u.created_at ASC
    LIMIT 1;
  END IF;

  IF keeper_id IS NULL THEN
    RAISE EXCEPTION 'No active user on manufacturing tenant to promote as admin';
  END IF;

  SELECT u.id INTO dup_id
  FROM identity.users u
  WHERE u.tenant_id = tid
    AND u.deleted_at IS NULL
    AND u.id <> keeper_id
    AND regexp_replace(COALESCE(u.mobile, ''), '\D', '', 'g') = admin_mobile
  LIMIT 1;

  IF dup_id IS NOT NULL THEN
    UPDATE identity.users
    SET mobile = NULL, deleted_at = NOW(), status = 'INACTIVE'
    WHERE id = dup_id;
  END IF;

  UPDATE identity.users
  SET
    mobile = admin_mobile,
    mpin_hash = v_mpin_hash,
    mpin_must_change = false,
    status = 'ACTIVE',
    deleted_at = NULL,
    first_name = COALESCE(NULLIF(first_name, ''), 'Company'),
    last_name = COALESCE(NULLIF(last_name, ''), 'Admin'),
    updated_at = NOW()
  WHERE id = keeper_id;

  INSERT INTO identity.user_roles (id, user_id, role_id)
  VALUES (gen_random_uuid(), keeper_id, owner_role_id)
  ON CONFLICT (user_id, role_id) DO NOTHING;

  RAISE NOTICE 'Admin login set: mobile % on user %', admin_mobile, keeper_id;
END $$;
