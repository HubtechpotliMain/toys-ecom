-- Phase 0.5: Catalog Rules + Brand PIM defaults
CREATE TABLE IF NOT EXISTS "catalog_rules" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"code" varchar(80) NOT NULL,
	"name" varchar(160) NOT NULL,
	"description" text,
	"scope" varchar(30) DEFAULT 'product_type' NOT NULL,
	"category_id" uuid,
	"product_type_id" uuid,
	"brand_id" uuid,
	"required_attributes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"required_content_sections" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"required_compliance_fields" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"required_media_roles" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"default_template_id" uuid,
	"min_seo_score" integer,
	"min_overall_score" integer,
	"is_active" boolean DEFAULT true NOT NULL,
	"priority" integer DEFAULT 100 NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"deleted_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "brand_pim_defaults" (
	"brand_id" uuid PRIMARY KEY NOT NULL,
	"default_product_type_id" uuid,
	"default_attribute_set_id" uuid,
	"default_template_id" uuid,
	"seo_title_template" varchar(255),
	"seo_description_template" text,
	"trust_badges" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"default_gst_rate" varchar(10),
	"default_hsn_code" varchar(20),
	"extra" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"created_by" uuid,
	"updated_by" uuid,
	"deleted_by" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "catalog_rules" ADD CONSTRAINT "catalog_rules_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "catalog_rules" ADD CONSTRAINT "catalog_rules_product_type_id_product_types_id_fk" FOREIGN KEY ("product_type_id") REFERENCES "public"."product_types"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "catalog_rules" ADD CONSTRAINT "catalog_rules_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "catalog_rules" ADD CONSTRAINT "catalog_rules_default_template_id_product_templates_id_fk" FOREIGN KEY ("default_template_id") REFERENCES "public"."product_templates"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "brand_pim_defaults" ADD CONSTRAINT "brand_pim_defaults_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "brand_pim_defaults" ADD CONSTRAINT "brand_pim_defaults_default_product_type_id_product_types_id_fk" FOREIGN KEY ("default_product_type_id") REFERENCES "public"."product_types"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "brand_pim_defaults" ADD CONSTRAINT "brand_pim_defaults_default_attribute_set_id_attribute_sets_id_fk" FOREIGN KEY ("default_attribute_set_id") REFERENCES "public"."attribute_sets"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "brand_pim_defaults" ADD CONSTRAINT "brand_pim_defaults_default_template_id_product_templates_id_fk" FOREIGN KEY ("default_template_id") REFERENCES "public"."product_templates"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_catalog_rules_code" ON "catalog_rules" USING btree ("code") WHERE deleted_at IS NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_catalog_rules_scope" ON "catalog_rules" USING btree ("scope","is_active");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_catalog_rules_type" ON "catalog_rules" USING btree ("product_type_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_catalog_rules_category" ON "catalog_rules" USING btree ("category_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_catalog_rules_brand" ON "catalog_rules" USING btree ("brand_id");
