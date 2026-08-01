-- Patch 0: PIM indexes/uniques missed by hand-cleaned 0058 + attributes.code canonical registry
-- Idempotent: IF NOT EXISTS throughout. Do not redesign tables.

-- ── attributes.code (canonical identifier for UI / rules / AI / search / APIs) ─
ALTER TABLE "attributes" ADD COLUMN IF NOT EXISTS "code" varchar(80);
--> statement-breakpoint
UPDATE "attributes"
SET "code" = lower(regexp_replace(regexp_replace(trim("name"), '[^a-zA-Z0-9]+', '_', 'g'), '^_|_$', '', 'g'))
WHERE "code" IS NULL OR "code" = '';
--> statement-breakpoint
-- Prefer seed-style short codes when name matches known display labels
UPDATE "attributes" SET "code" = 'max_load' WHERE "name" = 'Maximum Load (kg)';
--> statement-breakpoint
UPDATE "attributes" SET "code" = 'running_time' WHERE "name" = 'Running Time (min)';
--> statement-breakpoint
UPDATE "attributes" SET "code" = 'charging_time' WHERE "name" = 'Charging Time (min)';
--> statement-breakpoint
UPDATE "attributes" SET "code" = 'control_range' WHERE "name" = 'Control Range (m)';
--> statement-breakpoint
UPDATE "attributes" SET "code" = 'game_duration' WHERE "name" = 'Game Duration (min)';
--> statement-breakpoint
UPDATE "attributes" SET "code" = 'number_of_pieces' WHERE "name" = 'Number of Pieces';
--> statement-breakpoint
UPDATE "attributes" SET "code" = 'age_group' WHERE "name" = 'Age Group';
--> statement-breakpoint
UPDATE "attributes" SET "code" = 'skill_development' WHERE "name" = 'Skill Development';
--> statement-breakpoint
UPDATE "attributes" SET "code" = 'educational_objective' WHERE "name" = 'Educational Objective';
--> statement-breakpoint
UPDATE "attributes" SET "code" = 'learning_outcome' WHERE "name" = 'Learning Outcome';
--> statement-breakpoint
UPDATE "attributes" SET "code" = 'toy_theme' WHERE "name" = 'Toy Theme';
--> statement-breakpoint
UPDATE "attributes" SET "code" = 'licensed_character' WHERE "name" = 'Licensed Character';
--> statement-breakpoint
UPDATE "attributes" SET "code" = 'assembly_required' WHERE "name" = 'Assembly Required';
--> statement-breakpoint
UPDATE "attributes" SET "code" = 'difficulty_level' WHERE "name" = 'Difficulty Level';
--> statement-breakpoint
UPDATE "attributes" SET "code" = 'battery_required' WHERE "name" = 'Battery Required';
--> statement-breakpoint
UPDATE "attributes" SET "code" = 'battery_type' WHERE "name" = 'Battery Type';
--> statement-breakpoint
UPDATE "attributes" SET "code" = 'remote_included' WHERE "name" = 'Remote Included';
--> statement-breakpoint
UPDATE "attributes" SET "code" = 'fabric_type' WHERE "name" = 'Fabric Type';
--> statement-breakpoint
UPDATE "attributes" SET "code" = 'motor_power' WHERE "name" = 'Motor Power';
--> statement-breakpoint
UPDATE "attributes" SET "code" = 'instrument_type' WHERE "name" = 'Instrument Type';
--> statement-breakpoint
ALTER TABLE "attributes" ALTER COLUMN "code" SET NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_attributes_code" ON "attributes" USING btree ("code");
--> statement-breakpoint

-- ── Structure uniques / indexes (from pim.ts, missing in 0058) ───────────────
CREATE UNIQUE INDEX IF NOT EXISTS "uq_product_types_code" ON "product_types" USING btree ("code") WHERE deleted_at IS NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_product_types_active" ON "product_types" USING btree ("is_active");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_product_families_slug" ON "product_families" USING btree ("slug") WHERE deleted_at IS NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_product_families_brand" ON "product_families" USING btree ("brand_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_product_families_type" ON "product_families" USING btree ("product_type_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_attribute_groups_code" ON "attribute_groups" USING btree ("code");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_attribute_sets_code" ON "attribute_sets" USING btree ("code") WHERE deleted_at IS NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_attribute_sets_type" ON "attribute_sets" USING btree ("product_type_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_attribute_set_brand" ON "attribute_set_brands" USING btree ("attribute_set_id","brand_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_attribute_set_brands_brand" ON "attribute_set_brands" USING btree ("brand_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_set_attribute" ON "attribute_set_attributes" USING btree ("attribute_set_id","attribute_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_set_attributes_set" ON "attribute_set_attributes" USING btree ("attribute_set_id","sort_order");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_product_templates_code" ON "product_templates" USING btree ("code") WHERE deleted_at IS NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_product_templates_type" ON "product_templates" USING btree ("product_type_id");
--> statement-breakpoint

-- ── Product-scoped uniques (required for onConflict upserts) ─────────────────
CREATE UNIQUE INDEX IF NOT EXISTS "uq_product_attribute_typed" ON "product_attribute_values" USING btree ("product_id","attribute_id","locale");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_pav_product" ON "product_attribute_values" USING btree ("product_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_pav_attribute" ON "product_attribute_values" USING btree ("attribute_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_product_content_section" ON "product_content" USING btree ("product_id","section","locale");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_product_content_product" ON "product_content" USING btree ("product_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_product_compliance_product" ON "product_compliance" USING btree ("product_id");
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_product_media_role" ON "product_media" USING btree ("product_id","asset_id","role");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_product_media_product" ON "product_media" USING btree ("product_id","sort_order");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_product_media_asset" ON "product_media" USING btree ("asset_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_product_seo_focus" ON "product_seo" USING btree ("focus_keyword");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_product_intelligence_overall" ON "product_intelligence" USING btree ("overall_score");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_product_activity_product" ON "product_activity" USING btree ("product_id","created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_product_activity_event" ON "product_activity" USING btree ("event");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_pim_ext_type" ON "pim_product_extensions" USING btree ("product_type_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_pim_ext_family" ON "pim_product_extensions" USING btree ("family_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_pim_ext_flags" ON "pim_product_extensions" USING btree ("is_trending","is_new_arrival","is_best_seller");
--> statement-breakpoint

-- ── Attribute option uniqueness (seed idempotency) ───────────────────────────
CREATE UNIQUE INDEX IF NOT EXISTS "uq_attribute_values_attr_value" ON "attribute_values" USING btree ("attribute_id","value");
--> statement-breakpoint

-- ── Hot-path indexes for ProductView / PDP / search (query audit prep) ───────
CREATE INDEX IF NOT EXISTS "idx_product_variants_product" ON "product_variants" USING btree ("product_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_product_images_product" ON "product_images" USING btree ("product_id","sort_order");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_product_specifications_product" ON "product_specifications" USING btree ("product_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inventory_variant" ON "inventory" USING btree ("variant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_collection_products_product" ON "collection_products" USING btree ("product_id");
