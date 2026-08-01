-- Patch 0 query performance audit helpers
-- Run against a populated DB with: psql $DATABASE_URL -f database/scripts/pim-patch0-explain-analyze.sql
-- Review Seq Scan / high cost plans before Phase 2 storefront cutover.

-- PDP / ProductView hot path
EXPLAIN (ANALYZE, BUFFERS)
SELECT p.id, p.slug, p.name, p.base_price, p.status
FROM products p
WHERE p.slug = 'SAMPLE_SLUG' AND p.deleted_at IS NULL;

EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM product_variants WHERE product_id = '00000000-0000-0000-0000-000000000001';

EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM inventory WHERE variant_id IN (
  SELECT id FROM product_variants WHERE product_id = '00000000-0000-0000-0000-000000000001'
);

EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM product_images WHERE product_id = '00000000-0000-0000-0000-000000000001' ORDER BY sort_order;

EXPLAIN (ANALYZE, BUFFERS)
SELECT pav.*, a.code, a.name
FROM product_attribute_values pav
JOIN attributes a ON a.id = pav.attribute_id
WHERE pav.product_id = '00000000-0000-0000-0000-000000000001';

EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM product_content WHERE product_id = '00000000-0000-0000-0000-000000000001' ORDER BY sort_order;

EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM product_seo WHERE product_id = '00000000-0000-0000-0000-000000000001';

-- Collection / related
EXPLAIN (ANALYZE, BUFFERS)
SELECT cp.product_id FROM collection_products cp WHERE cp.collection_id = '00000000-0000-0000-0000-000000000002';

EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM product_relations WHERE product_id = '00000000-0000-0000-0000-000000000001';

-- Attribute registry
EXPLAIN (ANALYZE, BUFFERS)
SELECT * FROM attributes WHERE code = 'max_load';
