-- Phase 13.1 — Enterprise Marketing Automation Platform

-- Extend coupons table
ALTER TABLE "coupons" ADD COLUMN IF NOT EXISTS "name" varchar(255);
ALTER TABLE "coupons" ADD COLUMN IF NOT EXISTS "category" varchar(30) NOT NULL DEFAULT 'standard';
ALTER TABLE "coupons" ADD COLUMN IF NOT EXISTS "is_stackable" boolean NOT NULL DEFAULT false;
ALTER TABLE "coupons" ADD COLUMN IF NOT EXISTS "stack_group" varchar(50);
ALTER TABLE "coupons" ADD COLUMN IF NOT EXISTS "buy_x" integer;
ALTER TABLE "coupons" ADD COLUMN IF NOT EXISTS "get_y" integer;
ALTER TABLE "coupons" ADD COLUMN IF NOT EXISTS "metadata" jsonb NOT NULL DEFAULT '{}';
ALTER TABLE "coupons" ALTER COLUMN "type" TYPE varchar(30);

CREATE INDEX IF NOT EXISTS "idx_coupons_category" ON "coupons" ("category", "is_active");

-- Coupon applicability junction
CREATE TABLE IF NOT EXISTS "coupon_applicability" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "coupon_id" uuid NOT NULL REFERENCES "coupons"("id") ON DELETE CASCADE,
  "entity_type" varchar(30) NOT NULL,
  "entity_id" uuid NOT NULL,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "uq_coupon_applicability" ON "coupon_applicability" ("coupon_id", "entity_type", "entity_id");
CREATE INDEX IF NOT EXISTS "idx_coupon_applicability_coupon" ON "coupon_applicability" ("coupon_id");
CREATE INDEX IF NOT EXISTS "idx_coupon_applicability_entity" ON "coupon_applicability" ("entity_type", "entity_id");

-- Extend promotions table
ALTER TABLE "promotions" ADD COLUMN IF NOT EXISTS "promotion_type" varchar(30) NOT NULL DEFAULT 'limited_time';
ALTER TABLE "promotions" ADD COLUMN IF NOT EXISTS "min_order_amount" numeric(12, 2);
ALTER TABLE "promotions" ADD COLUMN IF NOT EXISTS "max_discount" numeric(12, 2);
ALTER TABLE "promotions" ADD COLUMN IF NOT EXISTS "priority" integer NOT NULL DEFAULT 100;
ALTER TABLE "promotions" ADD COLUMN IF NOT EXISTS "banner_image_url" varchar(500);
ALTER TABLE "promotions" ADD COLUMN IF NOT EXISTS "metadata" jsonb NOT NULL DEFAULT '{}';

CREATE INDEX IF NOT EXISTS "idx_promotions_type" ON "promotions" ("promotion_type", "is_active");

-- Promotion junction tables
CREATE TABLE IF NOT EXISTS "promotion_categories" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "promotion_id" uuid NOT NULL REFERENCES "promotions"("id") ON DELETE CASCADE,
  "category_id" uuid NOT NULL REFERENCES "categories"("id") ON DELETE CASCADE,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "uq_promotion_category" ON "promotion_categories" ("promotion_id", "category_id");
CREATE INDEX IF NOT EXISTS "idx_promotion_categories_promotion" ON "promotion_categories" ("promotion_id");

CREATE TABLE IF NOT EXISTS "promotion_brands" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "promotion_id" uuid NOT NULL REFERENCES "promotions"("id") ON DELETE CASCADE,
  "brand_id" uuid NOT NULL REFERENCES "brands"("id") ON DELETE CASCADE,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "uq_promotion_brand" ON "promotion_brands" ("promotion_id", "brand_id");
CREATE INDEX IF NOT EXISTS "idx_promotion_brands_promotion" ON "promotion_brands" ("promotion_id");

CREATE TABLE IF NOT EXISTS "promotion_collections" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "promotion_id" uuid NOT NULL REFERENCES "promotions"("id") ON DELETE CASCADE,
  "collection_id" uuid NOT NULL REFERENCES "collections"("id") ON DELETE CASCADE,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "uq_promotion_collection" ON "promotion_collections" ("promotion_id", "collection_id");
CREATE INDEX IF NOT EXISTS "idx_promotion_collections_promotion" ON "promotion_collections" ("promotion_id");

-- Campaign platform (Phase 13.3 schema)
CREATE TABLE IF NOT EXISTS "marketing_campaigns" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "name" varchar(255) NOT NULL,
  "slug" varchar(255) NOT NULL UNIQUE,
  "description" text,
  "channel" varchar(30) NOT NULL,
  "status" varchar(20) NOT NULL DEFAULT 'draft',
  "segment_id" uuid,
  "subject" varchar(500),
  "body_template" text,
  "scheduled_at" timestamptz,
  "sent_at" timestamptz,
  "recipient_count" integer NOT NULL DEFAULT 0,
  "metadata" jsonb NOT NULL DEFAULT '{}',
  "created_by" uuid,
  "updated_by" uuid,
  "deleted_by" uuid,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "deleted_at" timestamptz
);
CREATE INDEX IF NOT EXISTS "idx_marketing_campaigns_status" ON "marketing_campaigns" ("status", "scheduled_at");
CREATE INDEX IF NOT EXISTS "idx_marketing_campaigns_channel" ON "marketing_campaigns" ("channel");

CREATE TABLE IF NOT EXISTS "marketing_campaign_sends" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "campaign_id" uuid NOT NULL REFERENCES "marketing_campaigns"("id") ON DELETE CASCADE,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "channel" varchar(30) NOT NULL,
  "status" varchar(20) NOT NULL DEFAULT 'pending',
  "opened_at" timestamptz,
  "clicked_at" timestamptz,
  "converted_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_campaign_sends_campaign" ON "marketing_campaign_sends" ("campaign_id");
CREATE INDEX IF NOT EXISTS "idx_campaign_sends_user" ON "marketing_campaign_sends" ("user_id");
CREATE INDEX IF NOT EXISTS "idx_campaign_sends_status" ON "marketing_campaign_sends" ("status");

-- Segmentation
CREATE TABLE IF NOT EXISTS "marketing_segments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "name" varchar(255) NOT NULL,
  "slug" varchar(255) NOT NULL UNIQUE,
  "description" text,
  "segment_type" varchar(30) NOT NULL DEFAULT 'dynamic',
  "member_count" integer NOT NULL DEFAULT 0,
  "last_computed_at" timestamptz,
  "is_active" boolean NOT NULL DEFAULT true,
  "metadata" jsonb NOT NULL DEFAULT '{}',
  "created_by" uuid,
  "updated_by" uuid,
  "deleted_by" uuid,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "deleted_at" timestamptz
);
CREATE INDEX IF NOT EXISTS "idx_marketing_segments_active" ON "marketing_segments" ("is_active");

CREATE TABLE IF NOT EXISTS "marketing_segment_rules" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "segment_id" uuid NOT NULL REFERENCES "marketing_segments"("id") ON DELETE CASCADE,
  "field" varchar(100) NOT NULL,
  "operator" varchar(20) NOT NULL,
  "value" jsonb NOT NULL,
  "sort_order" integer NOT NULL DEFAULT 0,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_segment_rules_segment" ON "marketing_segment_rules" ("segment_id");

-- Automation workflows
CREATE TABLE IF NOT EXISTS "marketing_automation_workflows" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "name" varchar(255) NOT NULL,
  "slug" varchar(255) NOT NULL UNIQUE,
  "description" text,
  "trigger_event" varchar(100) NOT NULL,
  "trigger_config" jsonb NOT NULL DEFAULT '{}',
  "status" varchar(20) NOT NULL DEFAULT 'draft',
  "is_active" boolean NOT NULL DEFAULT false,
  "metadata" jsonb NOT NULL DEFAULT '{}',
  "created_by" uuid,
  "updated_by" uuid,
  "deleted_by" uuid,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "deleted_at" timestamptz
);
CREATE INDEX IF NOT EXISTS "idx_automation_workflows_trigger" ON "marketing_automation_workflows" ("trigger_event", "is_active");

CREATE TABLE IF NOT EXISTS "marketing_automation_steps" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "workflow_id" uuid NOT NULL REFERENCES "marketing_automation_workflows"("id") ON DELETE CASCADE,
  "step_type" varchar(30) NOT NULL,
  "step_config" jsonb NOT NULL DEFAULT '{}',
  "sort_order" integer NOT NULL DEFAULT 0,
  "delay_minutes" integer NOT NULL DEFAULT 0,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_automation_steps_workflow" ON "marketing_automation_steps" ("workflow_id", "sort_order");

CREATE TABLE IF NOT EXISTS "marketing_automation_runs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "workflow_id" uuid NOT NULL REFERENCES "marketing_automation_workflows"("id") ON DELETE CASCADE,
  "user_id" uuid REFERENCES "users"("id"),
  "trigger_event" varchar(100) NOT NULL,
  "trigger_payload" jsonb NOT NULL DEFAULT '{}',
  "status" varchar(20) NOT NULL DEFAULT 'running',
  "current_step_index" integer NOT NULL DEFAULT 0,
  "completed_at" timestamptz,
  "last_error" text,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_automation_runs_workflow" ON "marketing_automation_runs" ("workflow_id");
CREATE INDEX IF NOT EXISTS "idx_automation_runs_status" ON "marketing_automation_runs" ("status");
CREATE INDEX IF NOT EXISTS "idx_automation_runs_user" ON "marketing_automation_runs" ("user_id");

-- Events & analytics
CREATE TABLE IF NOT EXISTS "marketing_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "event_type" varchar(100) NOT NULL,
  "user_id" uuid REFERENCES "users"("id"),
  "payload" jsonb NOT NULL DEFAULT '{}',
  "processed_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_marketing_events_type" ON "marketing_events" ("event_type", "created_at");
CREATE INDEX IF NOT EXISTS "idx_marketing_events_user" ON "marketing_events" ("user_id");
CREATE INDEX IF NOT EXISTS "idx_marketing_events_unprocessed" ON "marketing_events" ("processed_at");

CREATE TABLE IF NOT EXISTS "marketing_ab_tests" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "name" varchar(255) NOT NULL,
  "slug" varchar(255) NOT NULL UNIQUE,
  "test_type" varchar(30) NOT NULL,
  "status" varchar(20) NOT NULL DEFAULT 'draft',
  "traffic_split" integer NOT NULL DEFAULT 50,
  "winner_variant_id" uuid,
  "starts_at" timestamptz,
  "ends_at" timestamptz,
  "metadata" jsonb NOT NULL DEFAULT '{}',
  "created_by" uuid,
  "updated_by" uuid,
  "deleted_by" uuid,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now(),
  "deleted_at" timestamptz
);
CREATE INDEX IF NOT EXISTS "idx_ab_tests_status" ON "marketing_ab_tests" ("status");

CREATE TABLE IF NOT EXISTS "marketing_ab_test_variants" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "test_id" uuid NOT NULL REFERENCES "marketing_ab_tests"("id") ON DELETE CASCADE,
  "name" varchar(100) NOT NULL,
  "variant_config" jsonb NOT NULL DEFAULT '{}',
  "impressions" integer NOT NULL DEFAULT 0,
  "conversions" integer NOT NULL DEFAULT 0,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_ab_test_variants_test" ON "marketing_ab_test_variants" ("test_id");

CREATE TABLE IF NOT EXISTS "marketing_analytics_daily" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "date" timestamptz NOT NULL,
  "metric_type" varchar(50) NOT NULL,
  "entity_type" varchar(50),
  "entity_id" uuid,
  "value" numeric(14, 2) NOT NULL DEFAULT '0',
  "count" integer NOT NULL DEFAULT 0,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "uq_marketing_analytics_daily" ON "marketing_analytics_daily" ("date", "metric_type", "entity_type", "entity_id");
CREATE INDEX IF NOT EXISTS "idx_marketing_analytics_metric" ON "marketing_analytics_daily" ("metric_type", "date");
