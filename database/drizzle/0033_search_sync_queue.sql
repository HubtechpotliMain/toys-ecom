-- Search Sync Queue — Migration 0033
-- Persistent event queue for decoupled search indexing

CREATE TABLE IF NOT EXISTS "search_sync_queue" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  "entity_type" varchar(50) NOT NULL,
  "entity_id" uuid NOT NULL,
  "action" varchar(20) NOT NULL DEFAULT 'upsert',
  "source" varchar(50),
  "status" varchar(20) NOT NULL DEFAULT 'pending',
  "attempts" integer NOT NULL DEFAULT 0,
  "error_message" text,
  "processed_at" timestamp with time zone,
  "created_at" timestamp with time zone NOT NULL DEFAULT now(),
  "updated_at" timestamp with time zone NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "idx_search_sync_queue_pending"
  ON "search_sync_queue" ("status", "created_at");

CREATE INDEX IF NOT EXISTS "idx_search_sync_queue_entity"
  ON "search_sync_queue" ("entity_type", "entity_id");
