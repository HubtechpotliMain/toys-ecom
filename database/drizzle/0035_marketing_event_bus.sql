-- Phase 13.5/13.6 — Segment members for event-driven segmentation

CREATE TABLE IF NOT EXISTS "marketing_segment_members" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "segment_id" uuid NOT NULL REFERENCES "marketing_segments"("id") ON DELETE CASCADE,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE CASCADE,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "uq_segment_member" ON "marketing_segment_members" ("segment_id", "user_id");
CREATE INDEX IF NOT EXISTS "idx_segment_members_segment" ON "marketing_segment_members" ("segment_id");
CREATE INDEX IF NOT EXISTS "idx_segment_members_user" ON "marketing_segment_members" ("user_id");
