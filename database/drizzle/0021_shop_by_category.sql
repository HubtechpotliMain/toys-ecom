-- Shop by Category: featured flag on categories + homepage mapping table

ALTER TABLE "categories" ADD COLUMN IF NOT EXISTS "is_featured" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_categories_featured" ON "categories" USING btree ("is_featured");--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "homepage_category_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"section_id" uuid NOT NULL,
	"category_id" uuid NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "homepage_category_items" ADD CONSTRAINT "homepage_category_items_section_id_homepage_sections_id_fk" FOREIGN KEY ("section_id") REFERENCES "public"."homepage_sections"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "homepage_category_items" ADD CONSTRAINT "homepage_category_items_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_homepage_category_items_section_category" ON "homepage_category_items" USING btree ("section_id","category_id");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_homepage_category_items_section_order" ON "homepage_category_items" USING btree ("section_id","sort_order");
