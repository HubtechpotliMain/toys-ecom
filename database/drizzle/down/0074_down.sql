-- Reverse of 0074. The age backfill is data, not schema; it is left in place
-- (the values are correct and harmless), only the new indexes are dropped.
DROP INDEX IF EXISTS "uq_coupon_usage_coupon_order";
DROP INDEX IF EXISTS "uq_warehouses_single_default";
DROP INDEX IF EXISTS "idx_discovery_dimension_products_product";
