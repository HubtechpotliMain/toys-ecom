-- Phase 6.1 — Enterprise Product Foundation (PLM primitives)

ALTER TABLE "products"
  ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'draft' NOT NULL,
  ADD COLUMN IF NOT EXISTS "approved_at" timestamp with time zone,
  ADD COLUMN IF NOT EXISTS "approved_by" uuid,
  ADD COLUMN IF NOT EXISTS "archived_at" timestamp with time zone;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'chk_products_status'
  ) THEN
    ALTER TABLE "products"
      ADD CONSTRAINT "chk_products_status"
      CHECK ("status" IN ('draft','pending_approval','approved','published','archived'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS "idx_products_status_updated"
  ON "products" ("status","updated_at" DESC);

CREATE INDEX IF NOT EXISTS "idx_products_active_updated"
  ON "products" ("is_active","updated_at" DESC);

-- Wizard autosave drafts per step (does not replace products table)
CREATE TABLE IF NOT EXISTS "product_drafts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "product_id" uuid NOT NULL,
  "step" varchar(30) NOT NULL,
  "data" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "status" varchar(20) DEFAULT 'draft' NOT NULL,
  "version" integer DEFAULT 1 NOT NULL,
  "updated_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_product_drafts_product_step"
  ON "product_drafts" ("product_id","step");

CREATE INDEX IF NOT EXISTS "idx_product_drafts_step_updated"
  ON "product_drafts" ("step","updated_at" DESC);

ALTER TABLE "product_drafts"
  ADD CONSTRAINT "product_drafts_product_id_products_id_fk"
  FOREIGN KEY ("product_id") REFERENCES "public"."products"("id")
  ON DELETE cascade ON UPDATE no action;

-- Flexible classification assignments using discovery_dimensions
CREATE TABLE IF NOT EXISTS "product_classifications" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "product_id" uuid NOT NULL,
  "dimension_type" varchar(50) NOT NULL,
  "dimension_id" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_product_classification"
  ON "product_classifications" ("product_id","dimension_type","dimension_id");

CREATE INDEX IF NOT EXISTS "idx_product_classification_dimension"
  ON "product_classifications" ("dimension_type","dimension_id");

ALTER TABLE "product_classifications"
  ADD CONSTRAINT "product_classifications_product_id_products_id_fk"
  FOREIGN KEY ("product_id") REFERENCES "public"."products"("id")
  ON DELETE cascade ON UPDATE no action;

ALTER TABLE "product_classifications"
  ADD CONSTRAINT "product_classifications_dimension_id_discovery_dimensions_id_fk"
  FOREIGN KEY ("dimension_id") REFERENCES "public"."discovery_dimensions"("id")
  ON DELETE cascade ON UPDATE no action;

-- Category-scoped dynamic attribute definitions (required, units, validation)
CREATE TABLE IF NOT EXISTS "category_attribute_definitions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "category_id" uuid NOT NULL,
  "attribute_id" uuid NOT NULL,
  "required" boolean DEFAULT false NOT NULL,
  "unit" varchar(30),
  "data_type" varchar(20) DEFAULT 'text' NOT NULL,
  "validation" jsonb DEFAULT '{}'::jsonb NOT NULL,
  "filterable" boolean DEFAULT true NOT NULL,
  "sortable" boolean DEFAULT false NOT NULL,
  "search_weight" integer DEFAULT 0 NOT NULL,
  "sort_order" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_category_attribute_definition"
  ON "category_attribute_definitions" ("category_id","attribute_id");

CREATE INDEX IF NOT EXISTS "idx_category_attribute_definitions_category"
  ON "category_attribute_definitions" ("category_id");

ALTER TABLE "category_attribute_definitions"
  ADD CONSTRAINT "category_attribute_definitions_category_id_categories_id_fk"
  FOREIGN KEY ("category_id") REFERENCES "public"."categories"("id")
  ON DELETE cascade ON UPDATE no action;

ALTER TABLE "category_attribute_definitions"
  ADD CONSTRAINT "category_attribute_definitions_attribute_id_attributes_id_fk"
  FOREIGN KEY ("attribute_id") REFERENCES "public"."attributes"("id")
  ON DELETE cascade ON UPDATE no action;

-- Variant option axes (Color/Size/etc) + value sets + variant mapping
CREATE TABLE IF NOT EXISTS "product_options" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "product_id" uuid NOT NULL,
  "code" varchar(50) NOT NULL,
  "name" varchar(100) NOT NULL,
  "sort_order" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_product_option_code"
  ON "product_options" ("product_id","code");

CREATE INDEX IF NOT EXISTS "idx_product_options_product"
  ON "product_options" ("product_id","sort_order");

ALTER TABLE "product_options"
  ADD CONSTRAINT "product_options_product_id_products_id_fk"
  FOREIGN KEY ("product_id") REFERENCES "public"."products"("id")
  ON DELETE cascade ON UPDATE no action;

CREATE TABLE IF NOT EXISTS "product_option_values" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "option_id" uuid NOT NULL,
  "value" varchar(100) NOT NULL,
  "sort_order" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_product_option_value"
  ON "product_option_values" ("option_id","value");

CREATE INDEX IF NOT EXISTS "idx_product_option_values_option"
  ON "product_option_values" ("option_id","sort_order");

ALTER TABLE "product_option_values"
  ADD CONSTRAINT "product_option_values_option_id_product_options_id_fk"
  FOREIGN KEY ("option_id") REFERENCES "public"."product_options"("id")
  ON DELETE cascade ON UPDATE no action;

CREATE TABLE IF NOT EXISTS "variant_option_values" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "variant_id" uuid NOT NULL,
  "option_id" uuid NOT NULL,
  "option_value_id" uuid NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_variant_option_value"
  ON "variant_option_values" ("variant_id","option_id");

CREATE INDEX IF NOT EXISTS "idx_variant_option_values_option_value"
  ON "variant_option_values" ("option_id","option_value_id");

ALTER TABLE "variant_option_values"
  ADD CONSTRAINT "variant_option_values_variant_id_product_variants_id_fk"
  FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id")
  ON DELETE cascade ON UPDATE no action;

ALTER TABLE "variant_option_values"
  ADD CONSTRAINT "variant_option_values_option_id_product_options_id_fk"
  FOREIGN KEY ("option_id") REFERENCES "public"."product_options"("id")
  ON DELETE cascade ON UPDATE no action;

ALTER TABLE "variant_option_values"
  ADD CONSTRAINT "variant_option_values_option_value_id_product_option_values_id_fk"
  FOREIGN KEY ("option_value_id") REFERENCES "public"."product_option_values"("id")
  ON DELETE cascade ON UPDATE no action;

