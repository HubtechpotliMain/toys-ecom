ALTER TABLE "brands" ADD COLUMN IF NOT EXISTS "sort_order" integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
UPDATE "brands" SET "sort_order" = 0 WHERE "sort_order" IS NULL;
