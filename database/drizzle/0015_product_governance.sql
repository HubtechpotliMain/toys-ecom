-- Phase 6.3 — Enterprise Product Governance

ALTER TABLE "products" DROP CONSTRAINT IF EXISTS "chk_products_status";
ALTER TABLE "products"
  ADD CONSTRAINT "chk_products_status"
  CHECK ("status" IN (
    'draft',
    'pending_approval',
    'changes_requested',
    'approved',
    'scheduled',
    'published',
    'archived'
  ));

ALTER TABLE "products"
  ADD COLUMN IF NOT EXISTS "scheduled_publish_at" timestamp with time zone,
  ADD COLUMN IF NOT EXISTS "scheduled_unpublish_at" timestamp with time zone,
  ADD COLUMN IF NOT EXISTS "rejected_at" timestamp with time zone,
  ADD COLUMN IF NOT EXISTS "rejected_by" uuid,
  ADD COLUMN IF NOT EXISTS "rejection_reason" text;

CREATE TABLE IF NOT EXISTS "product_workflow_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "product_id" uuid NOT NULL REFERENCES "products"("id") ON DELETE CASCADE,
  "from_status" varchar(30),
  "to_status" varchar(30) NOT NULL,
  "action" varchar(50) NOT NULL,
  "notes" text,
  "actor_id" uuid,
  "ip_address" varchar(45),
  "user_agent" text,
  "metadata" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_product_workflow_events_product"
  ON "product_workflow_events" ("product_id", "created_at" DESC);

CREATE TABLE IF NOT EXISTS "product_versions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "product_id" uuid NOT NULL REFERENCES "products"("id") ON DELETE CASCADE,
  "version_number" integer NOT NULL,
  "snapshot" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "change_summary" text,
  "reason" text,
  "created_by" uuid,
  "ip_address" varchar(45),
  "user_agent" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  CONSTRAINT "uq_product_versions_number" UNIQUE ("product_id", "version_number")
);

CREATE INDEX IF NOT EXISTS "idx_product_versions_product"
  ON "product_versions" ("product_id", "version_number" DESC);

CREATE TABLE IF NOT EXISTS "product_publish_schedules" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "product_id" uuid NOT NULL REFERENCES "products"("id") ON DELETE CASCADE,
  "action" varchar(20) NOT NULL,
  "scheduled_at" timestamp with time zone NOT NULL,
  "status" varchar(20) NOT NULL DEFAULT 'pending',
  "background_job_id" uuid,
  "created_by" uuid,
  "executed_at" timestamp with time zone,
  "error_message" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_product_publish_schedules_due"
  ON "product_publish_schedules" ("status", "scheduled_at");

CREATE TABLE IF NOT EXISTS "bulk_operations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "operation_type" varchar(50) NOT NULL,
  "status" varchar(30) NOT NULL DEFAULT 'pending',
  "total" integer NOT NULL DEFAULT 0,
  "processed" integer NOT NULL DEFAULT 0,
  "failed" integer NOT NULL DEFAULT 0,
  "payload" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "result_report" jsonb,
  "created_by" uuid,
  "started_at" timestamp with time zone,
  "completed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_bulk_operations_status"
  ON "bulk_operations" ("status", "created_at" DESC);

CREATE TABLE IF NOT EXISTS "bulk_operation_items" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "bulk_operation_id" uuid NOT NULL REFERENCES "bulk_operations"("id") ON DELETE CASCADE,
  "entity_type" varchar(50) NOT NULL DEFAULT 'product',
  "entity_id" uuid NOT NULL,
  "status" varchar(20) NOT NULL DEFAULT 'pending',
  "error_message" text,
  "result" jsonb,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_bulk_operation_items_bulk"
  ON "bulk_operation_items" ("bulk_operation_id", "status");

CREATE TABLE IF NOT EXISTS "admin_notifications" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "admin_user_id" uuid NOT NULL,
  "type" varchar(50) NOT NULL,
  "title" varchar(255) NOT NULL,
  "message" text NOT NULL,
  "link_url" text,
  "is_read" boolean NOT NULL DEFAULT false,
  "metadata" jsonb DEFAULT '{}'::jsonb,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_admin_notifications_user"
  ON "admin_notifications" ("admin_user_id", "is_read", "created_at" DESC);
