-- CoFoods brands for TS + KA + Rose Petal FG clone (branch desk catalog). Idempotent.

INSERT INTO catalog.tenant_brands (id, tenant_id, legal_entity_id, code, name, status, is_primary, created_at, updated_at)
VALUES
  ('a1111111-1111-4111-8111-111111111101', '21a80c99-1d21-4662-b019-0d496dd35d20', 'edc6e821-bc52-45ac-9f89-2a8e4f6c31ff', 'COFOODS-TS', 'CoFoods', 'ACTIVE', false, now(), now()),
  ('a1111111-1111-4111-8111-111111111102', '21a80c99-1d21-4662-b019-0d496dd35d20', '8987c740-9940-4ed9-8a0e-125ca6710540', 'COFOODS-KA', 'CoFoods', 'ACTIVE', false, now(), now())
ON CONFLICT (tenant_id, code) DO UPDATE
  SET legal_entity_id = EXCLUDED.legal_entity_id, name = EXCLUDED.name, status = 'ACTIVE', updated_at = now();

INSERT INTO catalog.tenant_products (id, tenant_id, code, name, tenant_brand_id, image_url, is_active, created_at, updated_at)
SELECT 'b2222222-2222-4222-8222-222222222201', '21a80c99-1d21-4662-b019-0d496dd35d20', 'FG-ROSE-PETAL-TS', 'Rose Petal', 'a1111111-1111-4111-8111-111111111101',
  (SELECT image_url FROM catalog.tenant_products WHERE tenant_id = '21a80c99-1d21-4662-b019-0d496dd35d20' AND code = 'FG-ROSE-PETAL' LIMIT 1),
  true, now(), now()
WHERE NOT EXISTS (
  SELECT 1 FROM catalog.tenant_products WHERE tenant_id = '21a80c99-1d21-4662-b019-0d496dd35d20' AND code = 'FG-ROSE-PETAL-TS'
);

INSERT INTO catalog.tenant_product_variants (
  id, tenant_id, tenant_product_id, variant_name, sku, selling_price, mrp, base_uom_id, net_quantity, is_active, created_at, updated_at
)
SELECT 'c3333333-3333-4333-8333-333333333301', '21a80c99-1d21-4662-b019-0d496dd35d20', tp.id,
       '50 Grams', 'FG-ROSE-PETAL-TS-250GM-V1', 399.00, 499.00, 'c37c34bb-89c7-4446-bab9-a0773d7a6450', 250, true, now(), now()
FROM catalog.tenant_products tp
WHERE tp.code = 'FG-ROSE-PETAL-TS' AND tp.tenant_id = '21a80c99-1d21-4662-b019-0d496dd35d20'
  AND NOT EXISTS (SELECT 1 FROM catalog.tenant_product_variants v WHERE v.tenant_id = tp.tenant_id AND v.sku = 'FG-ROSE-PETAL-TS-250GM-V1');

INSERT INTO catalog.tenant_product_variants (
  id, tenant_id, tenant_product_id, variant_name, sku, selling_price, mrp, base_uom_id, net_quantity, is_active, created_at, updated_at
)
SELECT 'c3333333-3333-4333-8333-333333333302', '21a80c99-1d21-4662-b019-0d496dd35d20', tp.id,
       '500 Grmas', 'FG-ROSE-PETAL-TS-V2', 599.00, 699.00, 'c37c34bb-89c7-4446-bab9-a0773d7a6450', 500, true, now(), now()
FROM catalog.tenant_products tp
WHERE tp.code = 'FG-ROSE-PETAL-TS' AND tp.tenant_id = '21a80c99-1d21-4662-b019-0d496dd35d20'
  AND NOT EXISTS (SELECT 1 FROM catalog.tenant_product_variants v WHERE v.tenant_id = tp.tenant_id AND v.sku = 'FG-ROSE-PETAL-TS-V2');

INSERT INTO manufacture.product_profiles (
  id, tenant_id, tenant_product_id, product_kind, mrp, sell_price, gst_percent, is_gst_applicable,
  primary_uom, finish_type, units_per_case, case_label_prefix, created_at, updated_at
)
SELECT 'd4444444-4444-4444-8444-444444444401', tp.tenant_id, tp.id, 'FINISHED_GOOD', 499.00, 399.00, 5.00, true, 'GM', 'BOTTLE', 12, 'CoFoods TS', now(), now()
FROM catalog.tenant_products tp
WHERE tp.code = 'FG-ROSE-PETAL-TS' AND tp.tenant_id = '21a80c99-1d21-4662-b019-0d496dd35d20'
  AND NOT EXISTS (SELECT 1 FROM manufacture.product_profiles pp WHERE pp.tenant_product_id = tp.id);

INSERT INTO catalog.tenant_products (id, tenant_id, code, name, tenant_brand_id, image_url, is_active, created_at, updated_at)
SELECT 'b2222222-2222-4222-8222-222222222202', '21a80c99-1d21-4662-b019-0d496dd35d20', 'FG-ROSE-PETAL-KA', 'Rose Petal', 'a1111111-1111-4111-8111-111111111102',
  (SELECT image_url FROM catalog.tenant_products WHERE tenant_id = '21a80c99-1d21-4662-b019-0d496dd35d20' AND code = 'FG-ROSE-PETAL' LIMIT 1),
  true, now(), now()
WHERE NOT EXISTS (
  SELECT 1 FROM catalog.tenant_products WHERE tenant_id = '21a80c99-1d21-4662-b019-0d496dd35d20' AND code = 'FG-ROSE-PETAL-KA'
);

INSERT INTO catalog.tenant_product_variants (
  id, tenant_id, tenant_product_id, variant_name, sku, selling_price, mrp, base_uom_id, net_quantity, is_active, created_at, updated_at
)
SELECT 'c3333333-3333-4333-8333-333333333303', '21a80c99-1d21-4662-b019-0d496dd35d20', tp.id,
       '50 Grams', 'FG-ROSE-PETAL-KA-250GM-V1', 399.00, 499.00, 'c37c34bb-89c7-4446-bab9-a0773d7a6450', 250, true, now(), now()
FROM catalog.tenant_products tp
WHERE tp.code = 'FG-ROSE-PETAL-KA' AND tp.tenant_id = '21a80c99-1d21-4662-b019-0d496dd35d20'
  AND NOT EXISTS (SELECT 1 FROM catalog.tenant_product_variants v WHERE v.tenant_id = tp.tenant_id AND v.sku = 'FG-ROSE-PETAL-KA-250GM-V1');

INSERT INTO catalog.tenant_product_variants (
  id, tenant_id, tenant_product_id, variant_name, sku, selling_price, mrp, base_uom_id, net_quantity, is_active, created_at, updated_at
)
SELECT 'c3333333-3333-4333-8333-333333333304', '21a80c99-1d21-4662-b019-0d496dd35d20', tp.id,
       '500 Grmas', 'FG-ROSE-PETAL-KA-V2', 599.00, 699.00, 'c37c34bb-89c7-4446-bab9-a0773d7a6450', 500, true, now(), now()
FROM catalog.tenant_products tp
WHERE tp.code = 'FG-ROSE-PETAL-KA' AND tp.tenant_id = '21a80c99-1d21-4662-b019-0d496dd35d20'
  AND NOT EXISTS (SELECT 1 FROM catalog.tenant_product_variants v WHERE v.tenant_id = tp.tenant_id AND v.sku = 'FG-ROSE-PETAL-KA-V2');

INSERT INTO manufacture.product_profiles (
  id, tenant_id, tenant_product_id, product_kind, mrp, sell_price, gst_percent, is_gst_applicable,
  primary_uom, finish_type, units_per_case, case_label_prefix, created_at, updated_at
)
SELECT 'd4444444-4444-4444-8444-444444444402', tp.tenant_id, tp.id, 'FINISHED_GOOD', 499.00, 399.00, 5.00, true, 'GM', 'BOTTLE', 12, 'CoFoods KA', now(), now()
FROM catalog.tenant_products tp
WHERE tp.code = 'FG-ROSE-PETAL-KA' AND tp.tenant_id = '21a80c99-1d21-4662-b019-0d496dd35d20'
  AND NOT EXISTS (SELECT 1 FROM manufacture.product_profiles pp WHERE pp.tenant_product_id = tp.id);
