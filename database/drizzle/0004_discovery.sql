CREATE TABLE IF NOT EXISTS "discovery_dimensions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "type" varchar(30) NOT NULL,
  "slug" varchar(255) NOT NULL,
  "name" varchar(255) NOT NULL,
  "description" text,
  "icon" varchar(50),
  "image_url" text,
  "parent_id" uuid,
  "sort_order" integer DEFAULT 0 NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "metadata" jsonb,
  "hero_title" varchar(255),
  "hero_subtitle" text,
  "hero_image_url" text,
  "buying_guide" text,
  "faq" jsonb,
  "seo_title" varchar(255),
  "seo_description" text,
  "canonical_path" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_discovery_dimensions_type_slug" ON "discovery_dimensions" USING btree ("type","slug");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_discovery_dimensions_type" ON "discovery_dimensions" USING btree ("type");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_discovery_dimensions_active" ON "discovery_dimensions" USING btree ("is_active");
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "discovery_dimension_products" (
  "dimension_id" uuid NOT NULL,
  "product_id" uuid NOT NULL,
  "sort_order" integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
ALTER TABLE "discovery_dimension_products" ADD CONSTRAINT "discovery_dimension_products_dimension_id_discovery_dimensions_id_fk" FOREIGN KEY ("dimension_id") REFERENCES "public"."discovery_dimensions"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "discovery_dimension_products" ADD CONSTRAINT "discovery_dimension_products_product_id_products_id_fk" FOREIGN KEY ("product_id") REFERENCES "public"."products"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_discovery_dimension_product" ON "discovery_dimension_products" USING btree ("dimension_id","product_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_discovery_dimension_products_dimension" ON "discovery_dimension_products" USING btree ("dimension_id");
--> statement-breakpoint
ALTER TABLE "collections" ADD COLUMN IF NOT EXISTS "collection_type" varchar(30) DEFAULT 'manual' NOT NULL;
--> statement-breakpoint
ALTER TABLE "collections" ADD COLUMN IF NOT EXISTS "rules" jsonb;
