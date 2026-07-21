DROP FUNCTION IF EXISTS analytics_ensure_event_partitions_ahead(int);
DROP FUNCTION IF EXISTS analytics_ensure_event_partition(int, int);
-- Note: reversing partitioning is intentionally not automated; restore from backup if needed.
DROP TABLE IF EXISTS "analytics_event_idempotency" CASCADE;
DROP TABLE IF EXISTS "analytics_alert_channels" CASCADE;
ALTER TABLE "customer_preferences" DROP COLUMN IF EXISTS "notification_whatsapp";
DROP TABLE IF EXISTS "whatsapp_queue" CASCADE;
DELETE FROM "ai_prompt_versions" WHERE "notes" = 'Document 015 analytics prompts';
DELETE FROM "ai_prompt_templates" WHERE "slug" LIKE 'analytics.insight_%';
