-- Rollback Phase 15.5–15.6
DROP INDEX IF EXISTS "idx_orders_created_cancelled";
DROP INDEX IF EXISTS "idx_event_tracking_occurred_at";
DROP TABLE IF EXISTS "analytics_aggregation_runs" CASCADE;
DROP TABLE IF EXISTS "analytics_alert_events" CASCADE;
DROP TABLE IF EXISTS "analytics_alert_rules" CASCADE;
DROP TABLE IF EXISTS "analytics_insights" CASCADE;
