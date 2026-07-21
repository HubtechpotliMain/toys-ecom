-- Rollback Phase 15.2–15.4 analytics extensions
DROP TABLE IF EXISTS "analytics_forecasts" CASCADE;
DROP TABLE IF EXISTS "analytics_export_jobs" CASCADE;
DROP TABLE IF EXISTS "analytics_scheduled_reports" CASCADE;
DROP TABLE IF EXISTS "analytics_saved_reports" CASCADE;
DROP TABLE IF EXISTS "analytics_report_definitions" CASCADE;
DELETE FROM "analytics_metric_definitions"
WHERE "key" IN ('inventory_value', 'demand_units', 'gross_profit', 'repeat_customers');
