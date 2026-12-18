-- CO Foods / manufacturing — find duplicate branch stock-request transfers (READ ONLY).
-- Run on production (from Mac with SSH to Coolify):
--
--   ssh -i ~/.ssh/coolify root@168.144.69.31
--   cd /opt/gumasta && docker compose exec -T postgres psql -U postgres -d gumasta -v ON_ERROR_STOP=1 \
--     -f infrastructure/coolify/cofoods-audit-duplicate-stock-transfers.sql
--
-- Or pipe from laptop after rsync:
--   ssh ... 'docker compose -f /opt/gumasta/docker-compose.yml exec -T postgres psql -U postgres -d gumasta' \
--     < infrastructure/coolify/cofoods-audit-duplicate-stock-transfers.sql

\echo '=== Tenant (CO Foods / Vedic Hivery manufacturing) ==='
SELECT t.id AS tenant_id, t.business_name, i.code AS industry
FROM identity.tenants t
JOIN master.industries i ON i.id = t.industry_id
WHERE t.deleted_at IS NULL
  AND i.code = 'MANUFACTURING'
  AND (
    t.id = '2ee13a0d-1512-4498-abc1-c98ce1c9e76c'::uuid
    OR t.business_name ILIKE '%vedic%hivery%'
  )
ORDER BY CASE WHEN t.id = '2ee13a0d-1512-4498-abc1-c98ce1c9e76c'::uuid THEN 0 ELSE 1 END
LIMIT 3;

\echo '=== Branch stock transfers — last 3 days (IST calendar) ==='
WITH tenant AS (
  SELECT t.id
  FROM identity.tenants t
  JOIN master.industries i ON i.id = t.industry_id
  WHERE t.deleted_at IS NULL
    AND i.code = 'MANUFACTURING'
    AND (
      t.id = '2ee13a0d-1512-4498-abc1-c98ce1c9e76c'::uuid
      OR t.business_name ILIKE '%vedic%hivery%'
    )
  ORDER BY CASE WHEN t.id = '2ee13a0d-1512-4498-abc1-c98ce1c9e76c'::uuid THEN 0 ELSE 1 END
  LIMIT 1
),
st AS (
  SELECT
    st.id,
    st.transfer_no,
    st.status,
    st.from_warehouse_id,
    st.to_warehouse_id,
    st.notes,
    st.created_at AT TIME ZONE 'Asia/Kolkata' AS created_ist,
    (regexp_match(st.notes, 'Branch stock request ([A-Z0-9-]+)'))[1] AS request_no
  FROM manufacture.stock_transfers st
  CROSS JOIN tenant tn
  WHERE st.tenant_id = tn.id
    AND st.notes LIKE 'Branch stock request%'
    AND st.status <> 'CANCELLED'
    AND st.created_at >= (timezone('Asia/Kolkata', date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') - interval '2 days'))
)
SELECT
  request_no,
  from_warehouse_id,
  to_warehouse_id,
  count(*) AS transfer_count,
  string_agg(transfer_no, ' | ' ORDER BY created_ist) AS transfer_nos,
  string_agg(status::text, ' | ' ORDER BY created_ist) AS statuses,
  string_agg(id::text, ' | ' ORDER BY created_ist) AS transfer_ids,
  min(created_ist) AS first_at_ist,
  max(created_ist) AS last_at_ist
FROM st
WHERE request_no IS NOT NULL
GROUP BY request_no, from_warehouse_id, to_warehouse_id
HAVING count(*) > 1
ORDER BY max(created_ist) DESC;

\echo '=== Stock requests with MORE than one linked transfer (any godown) ==='
WITH tenant AS (
  SELECT t.id
  FROM identity.tenants t
  JOIN master.industries i ON i.id = t.industry_id
  WHERE t.deleted_at IS NULL
    AND i.code = 'MANUFACTURING'
    AND (
      t.id = '2ee13a0d-1512-4498-abc1-c98ce1c9e76c'::uuid
      OR t.business_name ILIKE '%vedic%hivery%'
    )
  ORDER BY CASE WHEN t.id = '2ee13a0d-1512-4498-abc1-c98ce1c9e76c'::uuid THEN 0 ELSE 1 END
  LIMIT 1
),
req AS (
  SELECT
    sr.id,
    sr.request_no,
    sr.status,
    sr.stock_transfer_id,
    sr.approved_at AT TIME ZONE 'Asia/Kolkata' AS approved_ist,
    rb.name AS branch_name
  FROM manufacture.retail_branch_stock_requests sr
  JOIN manufacture.retail_branches rb ON rb.id = sr.retail_branch_id
  CROSS JOIN tenant tn
  WHERE sr.tenant_id = tn.id
    AND sr.created_at >= (timezone('Asia/Kolkata', date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') - interval '3 days'))
)
SELECT
  r.request_no,
  r.branch_name,
  r.status,
  r.stock_transfer_id AS primary_transfer_id,
  count(st.id) AS transfers_found,
  string_agg(st.transfer_no, ' | ' ORDER BY st.created_at) AS all_transfer_nos,
  string_agg(st.status::text, ' | ' ORDER BY st.created_at) AS all_statuses
FROM req r
JOIN manufacture.stock_transfers st
  ON st.tenant_id = (SELECT id FROM tenant)
 AND st.notes LIKE ('Branch stock request ' || r.request_no || '%')
 AND st.status <> 'CANCELLED'
GROUP BY r.id, r.request_no, r.branch_name, r.status, r.stock_transfer_id, r.approved_ist
HAVING count(st.id) > 1
ORDER BY r.approved_ist DESC NULLS LAST;

\echo '=== Line-level compare for suspected duplicate pair (same request, same variant qty doubled) ==='
WITH tenant AS (
  SELECT t.id
  FROM identity.tenants t
  JOIN master.industries i ON i.id = t.industry_id
  WHERE t.deleted_at IS NULL
    AND i.code = 'MANUFACTURING'
    AND (
      t.id = '2ee13a0d-1512-4498-abc1-c98ce1c9e76c'::uuid
      OR t.business_name ILIKE '%vedic%hivery%'
    )
  ORDER BY CASE WHEN t.id = '2ee13a0d-1512-4498-abc1-c98ce1c9e76c'::uuid THEN 0 ELSE 1 END
  LIMIT 1
),
dup_requests AS (
  SELECT (regexp_match(st.notes, 'Branch stock request ([A-Z0-9-]+)'))[1] AS request_no
  FROM manufacture.stock_transfers st
  CROSS JOIN tenant tn
  WHERE st.tenant_id = tn.id
    AND st.notes LIKE 'Branch stock request%'
    AND st.status <> 'CANCELLED'
    AND st.created_at >= (timezone('Asia/Kolkata', date_trunc('day', now() AT TIME ZONE 'Asia/Kolkata') - interval '2 days'))
  GROUP BY 1
  HAVING count(*) > 1
)
SELECT
  dr.request_no,
  st.transfer_no,
  st.status,
  stl.tenant_product_variant_id,
  stl.quantity,
  st.created_at AT TIME ZONE 'Asia/Kolkata' AS created_ist
FROM dup_requests dr
JOIN manufacture.stock_transfers st
  ON st.tenant_id = (SELECT id FROM tenant)
 AND st.notes LIKE ('Branch stock request ' || dr.request_no || '%')
 AND st.status <> 'CANCELLED'
JOIN manufacture.stock_transfer_lines stl ON stl.transfer_id = st.id
ORDER BY dr.request_no, st.transfer_no, stl.tenant_product_variant_id;
