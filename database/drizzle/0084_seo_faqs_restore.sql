-- Recreate seo_faqs table that was dropped by migration 0081_absurd_speed
-- Migration 0081 dropped it but the controller still queries GET /v1/seo/faqs/:entityType/:entityId
CREATE TABLE IF NOT EXISTS "seo_faqs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "entity_type" varchar(50) NOT NULL,
  "entity_id" uuid NOT NULL,
  "question" varchar(500) NOT NULL,
  "answer" text NOT NULL,
  "sort_order" integer NOT NULL DEFAULT 0,
  "is_ai_generated" boolean NOT NULL DEFAULT false,
  "is_active" boolean NOT NULL DEFAULT true,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_seo_faqs_entity"
  ON "seo_faqs" ("entity_type", "entity_id");
