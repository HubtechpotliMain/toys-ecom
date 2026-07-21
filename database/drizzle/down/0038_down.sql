-- Rollback Phase 15.1 analytics foundation
DROP TABLE IF EXISTS "analytics_kpi_daily" CASCADE;
DROP TABLE IF EXISTS "analytics_dashboard_definitions" CASCADE;
DROP TABLE IF EXISTS "analytics_metric_definitions" CASCADE;
DROP INDEX IF EXISTS "uq_event_tracking_idempotency";
DROP INDEX IF EXISTS "idx_event_tracking_unprocessed";
DROP INDEX IF EXISTS "idx_event_tracking_brand";
DROP INDEX IF EXISTS "idx_event_tracking_source";
ALTER TABLE "event_tracking" DROP COLUMN IF EXISTS "processed_at";
ALTER TABLE "event_tracking" DROP COLUMN IF EXISTS "event_version";
ALTER TABLE "event_tracking" DROP COLUMN IF EXISTS "idempotency_key";
ALTER TABLE "event_tracking" DROP COLUMN IF EXISTS "source_module";
ALTER TABLE "event_tracking" DROP COLUMN IF EXISTS "brand_id";
ALTER TABLE "event_tracking" DROP COLUMN IF EXISTS "anonymous_id";
DELETE FROM "permissions" WHERE "name" IN ('analytics:write', 'analytics:export', 'analytics:manage');
