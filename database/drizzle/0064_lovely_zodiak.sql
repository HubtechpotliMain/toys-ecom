CREATE TABLE "announcement_items" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"message" varchar(255) NOT NULL,
	"link_url" text,
	"open_in_new_tab" boolean DEFAULT false NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"sort_order" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	"deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "brand_pim_defaults" (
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
CREATE TABLE "catalog_rules" (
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
DROP INDEX "idx_transactions_cashfree_order";--> statement-breakpoint
ALTER TABLE "otp_codes" ALTER COLUMN "attempts" SET DATA TYPE integer;--> statement-breakpoint
ALTER TABLE "otp_codes" ALTER COLUMN "attempts" SET DEFAULT 0;--> statement-breakpoint
ALTER TABLE "attributes" ADD COLUMN "code" varchar(80) NOT NULL;--> statement-breakpoint
ALTER TABLE "product_specifications" ADD COLUMN "spec_group" varchar(100);--> statement-breakpoint
ALTER TABLE "product_variants" ADD COLUMN "mpn" varchar(100);--> statement-breakpoint
ALTER TABLE "product_variants" ADD COLUMN "is_active" boolean DEFAULT true NOT NULL;--> statement-breakpoint
ALTER TABLE "product_variants" ADD COLUMN "lifecycle_status" varchar(20) DEFAULT 'new' NOT NULL;--> statement-breakpoint
ALTER TABLE "brand_pim_defaults" ADD CONSTRAINT "brand_pim_defaults_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "brand_pim_defaults" ADD CONSTRAINT "brand_pim_defaults_default_product_type_id_product_types_id_fk" FOREIGN KEY ("default_product_type_id") REFERENCES "public"."product_types"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "brand_pim_defaults" ADD CONSTRAINT "brand_pim_defaults_default_attribute_set_id_attribute_sets_id_fk" FOREIGN KEY ("default_attribute_set_id") REFERENCES "public"."attribute_sets"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "brand_pim_defaults" ADD CONSTRAINT "brand_pim_defaults_default_template_id_product_templates_id_fk" FOREIGN KEY ("default_template_id") REFERENCES "public"."product_templates"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog_rules" ADD CONSTRAINT "catalog_rules_category_id_categories_id_fk" FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog_rules" ADD CONSTRAINT "catalog_rules_product_type_id_product_types_id_fk" FOREIGN KEY ("product_type_id") REFERENCES "public"."product_types"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog_rules" ADD CONSTRAINT "catalog_rules_brand_id_brands_id_fk" FOREIGN KEY ("brand_id") REFERENCES "public"."brands"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "catalog_rules" ADD CONSTRAINT "catalog_rules_default_template_id_product_templates_id_fk" FOREIGN KEY ("default_template_id") REFERENCES "public"."product_templates"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "idx_announcement_items_active_order" ON "announcement_items" USING btree ("is_active","sort_order");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_catalog_rules_code" ON "catalog_rules" USING btree ("code") WHERE deleted_at IS NULL;--> statement-breakpoint
CREATE INDEX "idx_catalog_rules_scope" ON "catalog_rules" USING btree ("scope","is_active");--> statement-breakpoint
CREATE INDEX "idx_catalog_rules_type" ON "catalog_rules" USING btree ("product_type_id");--> statement-breakpoint
CREATE INDEX "idx_catalog_rules_category" ON "catalog_rules" USING btree ("category_id");--> statement-breakpoint
CREATE INDEX "idx_catalog_rules_brand" ON "catalog_rules" USING btree ("brand_id");--> statement-breakpoint
CREATE INDEX "idx_sessions_expires" ON "sessions" USING btree ("expires_at");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_attribute_values_attr_value" ON "attribute_values" USING btree ("attribute_id","value");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_attributes_code" ON "attributes" USING btree ("code");--> statement-breakpoint
CREATE INDEX "idx_product_images_variant" ON "product_images" USING btree ("variant_id");--> statement-breakpoint
CREATE INDEX "idx_product_relations_related" ON "product_relations" USING btree ("related_product_id");--> statement-breakpoint
CREATE INDEX "idx_product_tags_tag" ON "product_tags" USING btree ("tag_id");--> statement-breakpoint
CREATE INDEX "idx_products_subcategory" ON "products" USING btree ("subcategory_id");--> statement-breakpoint
CREATE INDEX "idx_reserved_stock_order" ON "reserved_stock" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "idx_order_items_variant" ON "order_items" USING btree ("variant_id");--> statement-breakpoint
CREATE INDEX "idx_orders_coupon" ON "orders" USING btree ("coupon_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_transactions_cashfree_order" ON "transactions" USING btree ("cashfree_order_id");--> statement-breakpoint
CREATE UNIQUE INDEX "uq_transactions_cashfree_payment" ON "transactions" USING btree ("cashfree_payment_id");--> statement-breakpoint
CREATE INDEX "idx_reviews_product_status" ON "reviews" USING btree ("product_id","status");--> statement-breakpoint
ALTER TABLE "inventory" ADD CONSTRAINT "chk_inventory_quantity_non_negative" CHECK ("inventory"."quantity" >= 0);--> statement-breakpoint
ALTER TABLE "inventory" ADD CONSTRAINT "chk_inventory_reserved_non_negative" CHECK ("inventory"."reserved_quantity" >= 0);--> statement-breakpoint
ALTER TABLE "inventory" ADD CONSTRAINT "chk_inventory_reserved_lte_quantity" CHECK ("inventory"."reserved_quantity" <= "inventory"."quantity");