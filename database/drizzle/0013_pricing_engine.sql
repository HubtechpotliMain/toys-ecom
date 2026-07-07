-- Phase 6.2 — Enterprise Pricing Engine (variant-level)

ALTER TABLE "product_variants"
  ADD COLUMN IF NOT EXISTS "mrp" numeric(12, 2),
  ADD COLUMN IF NOT EXISTS "cost_price" numeric(12, 2);

CREATE TABLE IF NOT EXISTS "scheduled_variant_prices" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "variant_id" uuid NOT NULL,
  "name" varchar(120),
  "price" numeric(12, 2) NOT NULL,
  "compare_at_price" numeric(12, 2),
  "starts_at" timestamp with time zone NOT NULL,
  "ends_at" timestamp with time zone,
  "priority" integer DEFAULT 100 NOT NULL,
  "created_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "deleted_at" timestamp with time zone
);

CREATE INDEX IF NOT EXISTS "idx_scheduled_variant_prices_variant"
  ON "scheduled_variant_prices" ("variant_id","starts_at" DESC);

CREATE INDEX IF NOT EXISTS "idx_scheduled_variant_prices_active"
  ON "scheduled_variant_prices" ("starts_at","ends_at");

ALTER TABLE "scheduled_variant_prices"
  ADD CONSTRAINT "scheduled_variant_prices_variant_id_product_variants_id_fk"
  FOREIGN KEY ("variant_id") REFERENCES "public"."product_variants"("id")
  ON DELETE cascade ON UPDATE no action;

CREATE TABLE IF NOT EXISTS "pricing_history" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "entity_type" varchar(40) NOT NULL,
  "entity_id" uuid NOT NULL,
  "field" varchar(60) NOT NULL,
  "old_value" text,
  "new_value" text,
  "reason" varchar(120),
  "changed_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_pricing_history_entity"
  ON "pricing_history" ("entity_type","entity_id","created_at" DESC);

