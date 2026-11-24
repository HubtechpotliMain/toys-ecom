/**
 * Production migration entrypoint (plain Node, no tsx).
 * Used by docker/Dockerfile.api and API start scripts on boot.
 *
 * Also ensures critical columns that newer code requires, so a skipped/partial
 * drizzle journal cannot leave production on a broken schema (e.g. brands.sort_order).
 */
const { resolve, join } = require('path');
const { existsSync, readFileSync } = require('fs');
const { migrate } = require('drizzle-orm/postgres-js/migrator');
const { drizzle } = require('drizzle-orm/postgres-js');
const postgres = require('postgres');

/**
 * Default announcement strip, seeded ONLY when the table holds no live rows.
 *
 * This block runs on every API boot (railway.json's startCommand runs this
 * script before main.js). It used to be a plain INSERT … ON CONFLICT DO
 * NOTHING — but announcement_items had no unique constraint the conflict
 * clause could match, so the clause never fired and every boot appended four
 * more rows. Production reached 21 copies of each default (85 live rows) after
 * a day of deploys, and the storefront ticker repeated them verbatim. The seed
 * is now an INSERT … SELECT guarded by NOT EXISTS, i.e. a true first-boot
 * seed; migration 0078 additionally adds a partial unique index on the
 * normalised message so duplicates cannot be created by any path.
 */
const ANNOUNCEMENT_SEED_SQL = `
    INSERT INTO "announcement_items" ("message", "sort_order", "is_active")
    SELECT v.message, v.sort_order, true
    FROM (VALUES
      ('Free Shipping on Eligible Orders', 0),
      ('Fast Delivery Across India',       1),
      ('Cash on Delivery Available',       2),
      ('Easy Returns',                      3)
    ) AS v(message, sort_order)
    WHERE NOT EXISTS (
      SELECT 1 FROM "announcement_items" WHERE "deleted_at" IS NULL
    );
`;

// These CMS migrations back endpoints that the editor calls whenever a page is
// opened or published. Production has previously recorded a migration in the
// Drizzle journal while its transaction was absent from the live schema, so a
// journal-only migrate would let the API boot with guaranteed 500 responses.
// Both source migrations are additive and idempotent.
const CRITICAL_CMS_MIGRATIONS = [
  '0037_cms_experience_advanced.sql',
  '0070_cms_page_published_snapshot.sql',
];

const SEO_ENGINE_MIGRATION = '0031_seo_engine.sql';

/**
 * Makes replayed DDL tolerate a table that does not exist: a missing table
 * must skip its ALTER, never fail the boot (a failed boot migration refuses
 * to start the API in production).
 */
function tolerantDdl(sqlText) {
  return sqlText.replace(/ALTER TABLE (?!IF EXISTS)"/g, 'ALTER TABLE IF EXISTS "');
}

function resolveMigrationsFolder() {
  const candidates = [
    resolve(__dirname, '../drizzle'),
    resolve(process.cwd(), 'database/drizzle'),
    resolve(process.cwd(), '../database/drizzle'),
    resolve(process.cwd(), '../../database/drizzle'),
  ];
  return candidates.find((p) => existsSync(join(p, 'meta/_journal.json')));
}

async function ensureCriticalSchema(client, migrationsFolder) {
  await client.unsafe("SET client_min_messages = 'WARNING';");
  // Brands CRUD + public listBrands / homepage require this column (migration 0050).
  await client.unsafe(`
    ALTER TABLE "brands" ADD COLUMN IF NOT EXISTS "sort_order" integer DEFAULT 0 NOT NULL;
  `);
  await client.unsafe(`
    UPDATE "brands" SET "sort_order" = 0 WHERE "sort_order" IS NULL;
  `);
  await client.unsafe(`
    ALTER TABLE "brands" ADD COLUMN IF NOT EXISTS "meta_title" varchar(255);
  `);
  await client.unsafe(`
    ALTER TABLE "brands" ADD COLUMN IF NOT EXISTS "meta_description" varchar(500);
  `);
  await client.unsafe(`
    CREATE INDEX IF NOT EXISTS "idx_products_active_created"
      ON "products" ("is_active", "created_at" DESC)
      WHERE "deleted_at" IS NULL;
  `);
  await client.unsafe(`
    CREATE INDEX IF NOT EXISTS "idx_brands_active_sort"
      ON "brands" ("is_active", "sort_order")
      WHERE "deleted_at" IS NULL;
  `);

  // Banner Slot CMS (migration 0055) — ensure even if drizzle journal skipped / partial.
  await client.unsafe(`
    CREATE TABLE IF NOT EXISTS "banner_slots" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "name" varchar(255) NOT NULL,
      "position" varchar(64) DEFAULT 'hero' NOT NULL,
      "custom_position" integer,
      "layout" varchar(32) DEFAULT 'single' NOT NULL,
      "priority" integer DEFAULT 0 NOT NULL,
      "sort_order" integer DEFAULT 0 NOT NULL,
      "status" varchar(20) DEFAULT 'active' NOT NULL,
      "enable_train_sync" boolean DEFAULT false NOT NULL,
      "delay_after_train_ms" integer DEFAULT 0 NOT NULL,
      "slider_settings" jsonb DEFAULT '{}'::jsonb NOT NULL,
      "device_visibility" jsonb DEFAULT '{"desktop":true,"tablet":true,"mobile":true}'::jsonb NOT NULL,
      "display_rules" jsonb DEFAULT '{}'::jsonb NOT NULL,
      "created_at" timestamptz DEFAULT now() NOT NULL,
      "updated_at" timestamptz DEFAULT now() NOT NULL,
      "deleted_at" timestamptz
    );
  `);
  await client.unsafe(`
    CREATE TABLE IF NOT EXISTS "banner_items" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "slot_id" uuid NOT NULL REFERENCES "banner_slots"("id") ON DELETE cascade,
      "title" varchar(255),
      "subtitle" varchar(500),
      "description" text,
      "badge" varchar(100),
      "offer_tag" varchar(100),
      "discount_label" varchar(100),
      "desktop_image_url" text NOT NULL,
      "tablet_image_url" text,
      "mobile_image_url" text,
      "desktop_asset_id" uuid,
      "tablet_asset_id" uuid,
      "mobile_asset_id" uuid,
      "button1_text" varchar(100),
      "button1_link" text,
      "button2_text" varchar(100),
      "button2_link" text,
      "link_type" varchar(32) DEFAULT 'custom' NOT NULL,
      "link_target_id" uuid,
      "link_url" text,
      "open_in_new_tab" boolean DEFAULT false NOT NULL,
      "text_color" varchar(32),
      "overlay_color" varchar(32),
      "overlay_opacity" numeric(4, 2) DEFAULT '0.35',
      "text_align" varchar(20) DEFAULT 'center',
      "vertical_align" varchar(20) DEFAULT 'center',
      "cta_style" varchar(32) DEFAULT 'primary',
      "animation" varchar(32) DEFAULT 'fade',
      "sort_order" integer DEFAULT 0 NOT NULL,
      "status" varchar(20) DEFAULT 'active' NOT NULL,
      "starts_at" timestamptz,
      "ends_at" timestamptz,
      "impression_count" integer DEFAULT 0 NOT NULL,
      "click_count" integer DEFAULT 0 NOT NULL,
      "created_at" timestamptz DEFAULT now() NOT NULL,
      "updated_at" timestamptz DEFAULT now() NOT NULL,
      "deleted_at" timestamptz
    );
  `);
  await client.unsafe(`
    CREATE INDEX IF NOT EXISTS "idx_banner_slots_status_position"
      ON "banner_slots" ("status", "position", "sort_order");
  `);
  await client.unsafe(`
    CREATE INDEX IF NOT EXISTS "idx_banner_slots_priority" ON "banner_slots" ("priority");
  `);
  await client.unsafe(`
    CREATE INDEX IF NOT EXISTS "idx_banner_items_slot_order"
      ON "banner_items" ("slot_id", "sort_order");
  `);
  await client.unsafe(`
    CREATE INDEX IF NOT EXISTS "idx_banner_items_status" ON "banner_items" ("status");
  `);

  // Choose Your Adventure (migration 0057) — ensure even if drizzle journal skipped.
  await client.unsafe(`
    CREATE TABLE IF NOT EXISTS "homepage_adventure_items" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "section_id" uuid NOT NULL REFERENCES "homepage_sections"("id") ON DELETE CASCADE,
      "desktop_image_url" text,
      "mobile_image_url" text,
      "title" varchar(120) NOT NULL,
      "subtitle" varchar(200),
      "badge" varchar(40),
      "cta_label" varchar(40) DEFAULT 'Explore' NOT NULL,
      "href" text,
      "collection_id" uuid REFERENCES "collections"("id") ON DELETE SET NULL,
      "sort_order" integer DEFAULT 0 NOT NULL,
      "is_active" boolean DEFAULT true NOT NULL,
      "starts_at" timestamptz,
      "ends_at" timestamptz,
      "overlay_opacity" integer DEFAULT 70 NOT NULL,
      "text_position" varchar(16) DEFAULT 'bottom' NOT NULL,
      "accent_color" varchar(32),
      "created_at" timestamptz DEFAULT now() NOT NULL,
      "updated_at" timestamptz DEFAULT now() NOT NULL
    );
  `);
  await client.unsafe(`
    CREATE INDEX IF NOT EXISTS "idx_homepage_adventure_items_section_order"
      ON "homepage_adventure_items" ("section_id", "sort_order");
  `);

  // Variant lifecycle (migration 0063)
  await client.unsafe(`
    ALTER TABLE "product_variants" ADD COLUMN IF NOT EXISTS "is_active" boolean DEFAULT true NOT NULL;
  `);
  await client.unsafe(`
    ALTER TABLE "product_variants" ADD COLUMN IF NOT EXISTS "lifecycle_status" varchar(20) DEFAULT 'new' NOT NULL;
  `);

  await client.unsafe(`
    INSERT INTO "settings" ("id", "key", "value", "type", "description", "is_public", "created_at", "updated_at")
    VALUES (
      gen_random_uuid(),
      'homepage.trainAnimation.enabled',
      'true',
      'boolean',
      'When true, homepage train arrival animation plays before train-synced banners',
      true,
      now(),
      now()
    )
    ON CONFLICT ("key") DO NOTHING;
  `);
  await client.unsafe(`
    INSERT INTO "settings" ("id", "key", "value", "type", "description", "is_public", "created_at", "updated_at")
    VALUES (
      gen_random_uuid(),
      'homepage.trainAnimation.defaultDelayMs',
      '0',
      'number',
      'Default delay after train arrival before showing synced banners (ms)',
      true,
      now(),
      now()
    )
    ON CONFLICT ("key") DO NOTHING;
  `);

  // CMS Experience Platform (migration 0036) — pages list/admin require these columns.
  // Ensure page_versions exists before adding columns (migration 0081 drops it, dev push recreates but prod may not have it).
  await client.unsafe(`
    CREATE TABLE IF NOT EXISTS "page_versions" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "page_id" uuid NOT NULL REFERENCES "pages"("id") ON DELETE CASCADE,
      "version" integer NOT NULL,
      "title" varchar(255) NOT NULL,
      "content" text NOT NULL,
      "blocks" jsonb DEFAULT '[]'::jsonb NOT NULL,
      "status" varchar(30),
      "meta_title" varchar(255),
      "meta_description" text,
      "created_by" uuid,
      "created_at" timestamptz DEFAULT now() NOT NULL,
      "updated_at" timestamptz DEFAULT now() NOT NULL
    );
  `);
  await client.unsafe(`CREATE UNIQUE INDEX IF NOT EXISTS "uq_page_version" ON "page_versions" USING btree ("page_id","version");`);
  await client.unsafe(`CREATE INDEX IF NOT EXISTS "idx_page_versions_page" ON "page_versions" USING btree ("page_id");`);
  await client.unsafe(`ALTER TABLE "page_versions" ADD COLUMN IF NOT EXISTS "blocks" jsonb DEFAULT '[]'::jsonb NOT NULL;`);
  await client.unsafe(`ALTER TABLE "page_versions" ADD COLUMN IF NOT EXISTS "status" varchar(30);`);
  await client.unsafe(`ALTER TABLE "page_versions" ADD COLUMN IF NOT EXISTS "meta_title" varchar(255);`);
  await client.unsafe(`ALTER TABLE "page_versions" ADD COLUMN IF NOT EXISTS "meta_description" text;`);

  // Ensure cms_publish_events exists (migration 0081 drops it, not recreated by drizzle push in prod).
  await client.unsafe(`
    CREATE TABLE IF NOT EXISTS "cms_publish_events" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "entity_type" varchar(50) NOT NULL,
      "entity_id" uuid NOT NULL,
      "from_status" varchar(30),
      "to_status" varchar(30),
      "actor_id" uuid,
      "notes" text,
      "created_at" timestamptz DEFAULT now() NOT NULL
    );
  `);
  await client.unsafe(`CREATE INDEX IF NOT EXISTS "idx_cms_publish_events_entity" ON "cms_publish_events" USING btree ("entity_type","entity_id");`);

  // CMS Experience Platform (migration 0036) — pages list/admin require these columns.
  await client.unsafe(`ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "page_type" varchar(50) DEFAULT 'custom' NOT NULL;`);
  await client.unsafe(`ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "status" varchar(30) DEFAULT 'draft' NOT NULL;`);
  await client.unsafe(`ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "locale" varchar(10) DEFAULT 'en' NOT NULL;`);
  await client.unsafe(`ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "blocks" jsonb DEFAULT '[]'::jsonb NOT NULL;`);
  await client.unsafe(`ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "template_id" uuid;`);
  await client.unsafe(`ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "excerpt" text;`);
  await client.unsafe(`ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "cover_image_url" text;`);
  await client.unsafe(`ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "cover_asset_id" uuid;`);
  await client.unsafe(`ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "version" integer DEFAULT 1 NOT NULL;`);
  await client.unsafe(`ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "scheduled_at" timestamptz;`);
  await client.unsafe(`ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "created_by" uuid;`);
  await client.unsafe(`ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "updated_by" uuid;`);
  await client.unsafe(`ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "locked_by" uuid;`);
  await client.unsafe(`ALTER TABLE "pages" ADD COLUMN IF NOT EXISTS "locked_at" timestamptz;`);
  await client.unsafe(`CREATE INDEX IF NOT EXISTS "idx_pages_type_status" ON "pages" ("page_type", "status");`);
  await client.unsafe(`CREATE INDEX IF NOT EXISTS "idx_pages_locale" ON "pages" ("locale");`);
  await client.unsafe(`
    CREATE TABLE IF NOT EXISTS "cms_templates" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "name" varchar(255) NOT NULL,
      "slug" varchar(255) NOT NULL UNIQUE,
      "description" text,
      "page_type" varchar(50) DEFAULT 'custom' NOT NULL,
      "blocks" jsonb DEFAULT '[]'::jsonb NOT NULL,
      "is_active" boolean DEFAULT true NOT NULL,
      "created_at" timestamptz DEFAULT now() NOT NULL,
      "updated_at" timestamptz DEFAULT now() NOT NULL,
      "deleted_at" timestamptz
    );
  `);
  await client.unsafe(`
    CREATE TABLE IF NOT EXISTS "cms_menus" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "name" varchar(255) NOT NULL,
      "slug" varchar(255) NOT NULL UNIQUE,
      "location" varchar(50) NOT NULL,
      "locale" varchar(10) DEFAULT 'en' NOT NULL,
      "is_active" boolean DEFAULT true NOT NULL,
      "created_at" timestamptz DEFAULT now() NOT NULL,
      "updated_at" timestamptz DEFAULT now() NOT NULL,
      "deleted_at" timestamptz
    );
  `);
  await client.unsafe(`
    CREATE TABLE IF NOT EXISTS "cms_menu_items" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "menu_id" uuid NOT NULL REFERENCES "cms_menus"("id") ON DELETE CASCADE,
      "parent_id" uuid,
      "label" varchar(255) NOT NULL,
      "url" text,
      "page_id" uuid REFERENCES "pages"("id") ON DELETE SET NULL,
      "open_in_new_tab" boolean DEFAULT false NOT NULL,
      "sort_order" integer DEFAULT 0 NOT NULL,
      "is_active" boolean DEFAULT true NOT NULL,
      "created_at" timestamptz DEFAULT now() NOT NULL,
      "updated_at" timestamptz DEFAULT now() NOT NULL
    );
  `);
  await client.unsafe(`
    CREATE TABLE IF NOT EXISTS "cms_widgets" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "name" varchar(255) NOT NULL,
      "slug" varchar(255) NOT NULL UNIQUE,
      "widget_type" varchar(50) NOT NULL,
      "config" jsonb DEFAULT '{}'::jsonb NOT NULL,
      "placement" varchar(50) DEFAULT 'global' NOT NULL,
      "sort_order" integer DEFAULT 0 NOT NULL,
      "is_active" boolean DEFAULT true NOT NULL,
      "starts_at" timestamptz,
      "ends_at" timestamptz,
      "created_at" timestamptz DEFAULT now() NOT NULL,
      "updated_at" timestamptz DEFAULT now() NOT NULL,
      "deleted_at" timestamptz
    );
  `);

  // Trusted Brands Junction (migration 0056)
  await client.unsafe(`ALTER TABLE "brands" ADD COLUMN IF NOT EXISTS "logo_dark_url" text;`);
  await client.unsafe(`ALTER TABLE "brands" ADD COLUMN IF NOT EXISTS "logo_light_url" text;`);
  await client.unsafe(`ALTER TABLE "brands" ADD COLUMN IF NOT EXISTS "banner_url" text;`);
  await client.unsafe(`ALTER TABLE "brands" ADD COLUMN IF NOT EXISTS "brand_color" varchar(32);`);
  await client.unsafe(`ALTER TABLE "brands" ADD COLUMN IF NOT EXISTS "category_badge" varchar(40);`);
  await client.unsafe(`ALTER TABLE "brands" ADD COLUMN IF NOT EXISTS "is_official_partner" boolean DEFAULT false NOT NULL;`);
  await client.unsafe(`ALTER TABLE "brands" ADD COLUMN IF NOT EXISTS "show_on_homepage" boolean DEFAULT false NOT NULL;`);
  await client.unsafe(`
    CREATE TABLE IF NOT EXISTS "homepage_brand_items" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "section_id" uuid NOT NULL REFERENCES "homepage_sections"("id") ON DELETE CASCADE,
      "brand_id" uuid NOT NULL REFERENCES "brands"("id") ON DELETE CASCADE,
      "row" integer DEFAULT 1 NOT NULL,
      "sort_order" integer DEFAULT 0 NOT NULL,
      "is_active" boolean DEFAULT true NOT NULL,
      "created_at" timestamptz DEFAULT now() NOT NULL,
      "updated_at" timestamptz DEFAULT now() NOT NULL
    );
  `);
  await client.unsafe(`
    CREATE UNIQUE INDEX IF NOT EXISTS "uq_homepage_brand_items_section_brand"
      ON "homepage_brand_items" ("section_id", "brand_id");
  `);
  await client.unsafe(`
    CREATE INDEX IF NOT EXISTS "idx_homepage_brand_items_section_row"
      ON "homepage_brand_items" ("section_id", "row", "sort_order");
  `);

  // Customer Experience Platform (migration 0042) — confirmed missing in production
  // (relation "cx_browsing_history" does not exist) despite __drizzle_migrations
  // recording 0042 as applied — the migration's own transaction evidently failed
  // and rolled back at some point without being retried. Homepage/browsing-history/
  // recommendation-tracking endpoints depend on these tables unconditionally (no
  // existence check), so a missing table here 500s the entire homepage. Re-running
  // is safe: every statement below is IF NOT EXISTS / ON CONFLICT DO NOTHING, matching
  // the source migration (database/drizzle/0042_cx_platform.sql) exactly.
  await client.unsafe(`
    ALTER TABLE "customer_preferences"
      ADD COLUMN IF NOT EXISTS "currency" varchar(10) NOT NULL DEFAULT 'INR',
      ADD COLUMN IF NOT EXISTS "theme" varchar(30) NOT NULL DEFAULT 'system',
      ADD COLUMN IF NOT EXISTS "accessibility" jsonb NOT NULL DEFAULT '{}'::jsonb,
      ADD COLUMN IF NOT EXISTS "favorite_category_ids" jsonb NOT NULL DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS "favorite_brand_ids" jsonb NOT NULL DEFAULT '[]'::jsonb,
      ADD COLUMN IF NOT EXISTS "notification_low_stock" boolean NOT NULL DEFAULT true,
      ADD COLUMN IF NOT EXISTS "notification_price_drop" boolean NOT NULL DEFAULT true,
      ADD COLUMN IF NOT EXISTS "notification_back_in_stock" boolean NOT NULL DEFAULT true;
  `);
  await client.unsafe(`
    CREATE TABLE IF NOT EXISTS "cx_customer_profiles" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "user_id" uuid REFERENCES "users"("id") ON DELETE cascade,
      "guest_id" varchar(255),
      "brand_id" uuid,
      "preferred_category_ids" jsonb NOT NULL DEFAULT '[]'::jsonb,
      "preferred_brand_ids" jsonb NOT NULL DEFAULT '[]'::jsonb,
      "age_groups" jsonb NOT NULL DEFAULT '[]'::jsonb,
      "favorite_themes" jsonb NOT NULL DEFAULT '[]'::jsonb,
      "price_min" numeric(12, 2),
      "price_max" numeric(12, 2),
      "language" varchar(10) NOT NULL DEFAULT 'en',
      "currency" varchar(10) NOT NULL DEFAULT 'INR',
      "region" varchar(50),
      "loyalty_tier" varchar(30) NOT NULL DEFAULT 'bronze',
      "engagement_score" integer NOT NULL DEFAULT 0,
      "personalization_score" integer NOT NULL DEFAULT 0,
      "consent_personalization" boolean NOT NULL DEFAULT true,
      "consent_analytics" boolean NOT NULL DEFAULT true,
      "consent_marketing" boolean NOT NULL DEFAULT false,
      "last_active_at" timestamptz,
      "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb,
      "created_at" timestamptz NOT NULL DEFAULT now(),
      "updated_at" timestamptz NOT NULL DEFAULT now()
    );
  `);
  await client.unsafe(`CREATE UNIQUE INDEX IF NOT EXISTS "uq_cx_profile_user" ON "cx_customer_profiles" ("user_id");`);
  await client.unsafe(`CREATE INDEX IF NOT EXISTS "idx_cx_profile_guest" ON "cx_customer_profiles" ("guest_id");`);
  await client.unsafe(`CREATE INDEX IF NOT EXISTS "idx_cx_profile_engagement" ON "cx_customer_profiles" ("engagement_score");`);

  await client.unsafe(`
    CREATE TABLE IF NOT EXISTS "cx_browsing_history" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "user_id" uuid REFERENCES "users"("id") ON DELETE set null,
      "guest_id" varchar(255),
      "entity_type" varchar(30) NOT NULL,
      "entity_id" varchar(255) NOT NULL,
      "entity_slug" varchar(255),
      "label" varchar(255),
      "viewed_at" timestamptz NOT NULL DEFAULT now(),
      "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb
    );
  `);
  await client.unsafe(`CREATE INDEX IF NOT EXISTS "idx_cx_browse_user_time" ON "cx_browsing_history" ("user_id", "viewed_at");`);
  await client.unsafe(`CREATE INDEX IF NOT EXISTS "idx_cx_browse_guest_time" ON "cx_browsing_history" ("guest_id", "viewed_at");`);
  await client.unsafe(`CREATE INDEX IF NOT EXISTS "idx_cx_browse_entity" ON "cx_browsing_history" ("entity_type", "entity_id");`);

  await client.unsafe(`
    CREATE TABLE IF NOT EXISTS "cx_recent_searches" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "user_id" uuid REFERENCES "users"("id") ON DELETE set null,
      "guest_id" varchar(255),
      "query" varchar(500) NOT NULL,
      "result_count" integer,
      "searched_at" timestamptz NOT NULL DEFAULT now(),
      "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb
    );
  `);
  await client.unsafe(`CREATE INDEX IF NOT EXISTS "idx_cx_searches_user" ON "cx_recent_searches" ("user_id", "searched_at");`);
  await client.unsafe(`CREATE INDEX IF NOT EXISTS "idx_cx_searches_guest" ON "cx_recent_searches" ("guest_id", "searched_at");`);

  await client.unsafe(`
    CREATE TABLE IF NOT EXISTS "cx_compare_sessions" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "user_id" uuid REFERENCES "users"("id") ON DELETE set null,
      "guest_id" varchar(255),
      "share_token" varchar(64),
      "created_at" timestamptz NOT NULL DEFAULT now(),
      "updated_at" timestamptz NOT NULL DEFAULT now()
    );
  `);
  await client.unsafe(`CREATE INDEX IF NOT EXISTS "idx_cx_compare_user" ON "cx_compare_sessions" ("user_id");`);
  await client.unsafe(`CREATE INDEX IF NOT EXISTS "idx_cx_compare_guest" ON "cx_compare_sessions" ("guest_id");`);
  await client.unsafe(`CREATE UNIQUE INDEX IF NOT EXISTS "uq_cx_compare_share" ON "cx_compare_sessions" ("share_token");`);

  await client.unsafe(`
    CREATE TABLE IF NOT EXISTS "cx_compare_items" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "session_id" uuid NOT NULL REFERENCES "cx_compare_sessions"("id") ON DELETE cascade,
      "product_id" uuid NOT NULL REFERENCES "products"("id") ON DELETE cascade,
      "sort_order" integer NOT NULL DEFAULT 0,
      "created_at" timestamptz NOT NULL DEFAULT now(),
      "updated_at" timestamptz NOT NULL DEFAULT now()
    );
  `);
  await client.unsafe(`CREATE UNIQUE INDEX IF NOT EXISTS "uq_cx_compare_product" ON "cx_compare_items" ("session_id", "product_id");`);
  await client.unsafe(`CREATE INDEX IF NOT EXISTS "idx_cx_compare_items_session" ON "cx_compare_items" ("session_id");`);

  await client.unsafe(`
    CREATE TABLE IF NOT EXISTS "cx_saved_filters" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
      "name" varchar(120) NOT NULL,
      "filter_payload" jsonb NOT NULL DEFAULT '{}'::jsonb,
      "is_default" boolean NOT NULL DEFAULT false,
      "created_at" timestamptz NOT NULL DEFAULT now(),
      "updated_at" timestamptz NOT NULL DEFAULT now()
    );
  `);
  await client.unsafe(`CREATE INDEX IF NOT EXISTS "idx_cx_saved_filters_user" ON "cx_saved_filters" ("user_id");`);

  await client.unsafe(`
    CREATE TABLE IF NOT EXISTS "cx_experience_rules" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "slug" varchar(100) NOT NULL UNIQUE,
      "name" varchar(255) NOT NULL,
      "rule_type" varchar(50) NOT NULL,
      "priority" integer NOT NULL DEFAULT 100,
      "is_active" boolean NOT NULL DEFAULT true,
      "conditions" jsonb NOT NULL DEFAULT '{}'::jsonb,
      "actions" jsonb NOT NULL DEFAULT '{}'::jsonb,
      "brand_id" uuid,
      "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb,
      "created_at" timestamptz NOT NULL DEFAULT now(),
      "updated_at" timestamptz NOT NULL DEFAULT now()
    );
  `);
  await client.unsafe(`CREATE INDEX IF NOT EXISTS "idx_cx_rules_type_active" ON "cx_experience_rules" ("rule_type", "is_active");`);
  await client.unsafe(`CREATE INDEX IF NOT EXISTS "idx_cx_rules_priority" ON "cx_experience_rules" ("priority");`);

  await client.unsafe(`
    CREATE TABLE IF NOT EXISTS "cx_smart_collections" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "slug" varchar(100) NOT NULL UNIQUE,
      "name" varchar(255) NOT NULL,
      "description" text,
      "strategy" varchar(50) NOT NULL,
      "config" jsonb NOT NULL DEFAULT '{}'::jsonb,
      "is_active" boolean NOT NULL DEFAULT true,
      "sort_order" integer NOT NULL DEFAULT 0,
      "brand_id" uuid,
      "created_at" timestamptz NOT NULL DEFAULT now(),
      "updated_at" timestamptz NOT NULL DEFAULT now()
    );
  `);
  await client.unsafe(`CREATE INDEX IF NOT EXISTS "idx_cx_smart_collections_active" ON "cx_smart_collections" ("is_active", "sort_order");`);

  await client.unsafe(`
    CREATE TABLE IF NOT EXISTS "cx_events" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "event_type" varchar(80) NOT NULL,
      "user_id" uuid REFERENCES "users"("id") ON DELETE set null,
      "guest_id" varchar(255),
      "session_id" varchar(100),
      "brand_id" uuid,
      "payload" jsonb NOT NULL DEFAULT '{}'::jsonb,
      "processed_at" timestamptz,
      "created_at" timestamptz NOT NULL DEFAULT now()
    );
  `);
  await client.unsafe(`CREATE INDEX IF NOT EXISTS "idx_cx_events_type_time" ON "cx_events" ("event_type", "created_at");`);
  await client.unsafe(`CREATE INDEX IF NOT EXISTS "idx_cx_events_user" ON "cx_events" ("user_id", "created_at");`);
  await client.unsafe(`CREATE INDEX IF NOT EXISTS "idx_cx_events_unprocessed" ON "cx_events" ("processed_at");`);

  await client.unsafe(`
    CREATE TABLE IF NOT EXISTS "cx_recommendation_impressions" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "user_id" uuid REFERENCES "users"("id") ON DELETE set null,
      "guest_id" varchar(255),
      "block" varchar(80) NOT NULL,
      "product_id" uuid REFERENCES "products"("id") ON DELETE set null,
      "position" integer,
      "surface" varchar(80),
      "created_at" timestamptz NOT NULL DEFAULT now()
    );
  `);
  await client.unsafe(`CREATE INDEX IF NOT EXISTS "idx_cx_rec_imp_block" ON "cx_recommendation_impressions" ("block", "created_at");`);
  await client.unsafe(`CREATE INDEX IF NOT EXISTS "idx_cx_rec_imp_user" ON "cx_recommendation_impressions" ("user_id");`);

  await client.unsafe(`
    CREATE TABLE IF NOT EXISTS "cx_recommendation_clicks" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "user_id" uuid REFERENCES "users"("id") ON DELETE set null,
      "guest_id" varchar(255),
      "block" varchar(80) NOT NULL,
      "product_id" uuid REFERENCES "products"("id") ON DELETE set null,
      "position" integer,
      "surface" varchar(80),
      "revenue" numeric(12, 2),
      "created_at" timestamptz NOT NULL DEFAULT now()
    );
  `);
  await client.unsafe(`CREATE INDEX IF NOT EXISTS "idx_cx_rec_click_block" ON "cx_recommendation_clicks" ("block", "created_at");`);
  await client.unsafe(`CREATE INDEX IF NOT EXISTS "idx_cx_rec_click_user" ON "cx_recommendation_clicks" ("user_id");`);

  await client.unsafe(`
    CREATE TABLE IF NOT EXISTS "cx_recommendation_daily" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "date" date NOT NULL,
      "block" varchar(80) NOT NULL,
      "impressions" integer NOT NULL DEFAULT 0,
      "clicks" integer NOT NULL DEFAULT 0,
      "conversions" integer NOT NULL DEFAULT 0,
      "revenue" numeric(12, 2) NOT NULL DEFAULT '0',
      "created_at" timestamptz NOT NULL DEFAULT now(),
      "updated_at" timestamptz NOT NULL DEFAULT now()
    );
  `);
  await client.unsafe(`CREATE UNIQUE INDEX IF NOT EXISTS "uq_cx_rec_daily" ON "cx_recommendation_daily" ("date", "block");`);

  await client.unsafe(`
    CREATE TABLE IF NOT EXISTS "cx_gift_finder_sessions" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "user_id" uuid REFERENCES "users"("id") ON DELETE set null,
      "guest_id" varchar(255),
      "answers" jsonb NOT NULL DEFAULT '{}'::jsonb,
      "result_count" integer NOT NULL DEFAULT 0,
      "correlation_id" varchar(100),
      "created_at" timestamptz NOT NULL DEFAULT now(),
      "updated_at" timestamptz NOT NULL DEFAULT now()
    );
  `);
  await client.unsafe(`CREATE INDEX IF NOT EXISTS "idx_cx_gift_sessions_user" ON "cx_gift_finder_sessions" ("user_id", "created_at");`);

  await client.unsafe(`
    CREATE TABLE IF NOT EXISTS "cx_consent_audit" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "user_id" uuid REFERENCES "users"("id") ON DELETE set null,
      "guest_id" varchar(255),
      "consent_type" varchar(50) NOT NULL,
      "granted" boolean NOT NULL,
      "source" varchar(50) NOT NULL DEFAULT 'preferences',
      "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb,
      "created_at" timestamptz NOT NULL DEFAULT now()
    );
  `);
  await client.unsafe(`CREATE INDEX IF NOT EXISTS "idx_cx_consent_user" ON "cx_consent_audit" ("user_id", "created_at");`);

  await client.unsafe(`
    INSERT INTO "cx_experience_rules" ("slug", "name", "rule_type", "priority", "conditions", "actions")
    VALUES
      ('homepage-continue-shopping', 'Show Continue Shopping', 'homepage_section', 10,
       '{"minViews": 1}'::jsonb, '{"section": "continue_shopping", "enabled": true}'::jsonb),
      ('homepage-wishlist-recs', 'Wishlist-based recommendations', 'homepage_section', 20,
       '{"hasWishlist": true}'::jsonb, '{"section": "based_on_wishlist", "enabled": true}'::jsonb),
      ('rec-ai-boost', 'AI recommendation boost for engaged users', 'recommendation', 30,
       '{"minEngagementScore": 50}'::jsonb, '{"preferAi": true, "boost": 1.2}'::jsonb),
      ('festival-seasonal', 'Festival seasonal picks', 'smart_collection', 40,
       '{"seasonal": true}'::jsonb, '{"collectionSlug": "festival-picks"}'::jsonb)
    ON CONFLICT ("slug") DO NOTHING;
  `);
  await client.unsafe(`
    INSERT INTO "cx_smart_collections" ("slug", "name", "description", "strategy", "config", "sort_order")
    VALUES
      ('recommended-for-you', 'Recommended For You', 'Personalized picks from your profile', 'recommended_for_you', '{}'::jsonb, 1),
      ('best-sellers', 'Best Sellers', 'Top selling toys', 'best_sellers', '{}'::jsonb, 2),
      ('trending', 'Trending', 'What shoppers love right now', 'trending', '{}'::jsonb, 3),
      ('new-arrivals', 'New Arrivals', 'Fresh toys just in', 'new_arrivals', '{}'::jsonb, 4),
      ('festival-picks', 'Festival Picks', 'Seasonal festival gifts', 'festival_picks', '{}'::jsonb, 5),
      ('budget-picks', 'Budget Picks', 'Great toys under budget', 'budget_picks', '{"maxPrice": 999}'::jsonb, 6),
      ('premium-picks', 'Premium Picks', 'Premium curated toys', 'premium_picks', '{"minPrice": 2000}'::jsonb, 7),
      ('learning-toys', 'Learning Toys', 'Educational play', 'learning_toys', '{"themes": ["learning"]}'::jsonb, 8),
      ('stem-collection', 'STEM Collection', 'Science, tech, engineering & math', 'stem', '{"themes": ["stem"]}'::jsonb, 9),
      ('age-based', 'Age Based Collection', 'Matched to preferred ages', 'age_based', '{}'::jsonb, 10)
    ON CONFLICT ("slug") DO NOTHING;
  `);
  await client.unsafe(`
    INSERT INTO "ai_prompt_templates" ("slug", "name", "module", "description", "status")
    VALUES
      ('cx.gift_finder', 'CX Gift Finder', 'cx', 'Gift recommendation from age/budget/occasion', 'active'),
      ('cx.shopping_assistant', 'CX Shopping Assistant', 'cx', 'Conversational toy shopping help', 'active'),
      ('cx.smart_collection', 'CX Smart Collection', 'cx', 'Generate smart collection product criteria', 'active'),
      ('cx.cross_sell', 'CX Cross Sell', 'cx', 'Cross-sell and upsell suggestions', 'active')
    ON CONFLICT ("slug") DO NOTHING;
  `);

  // Cashfree + Shiprocket production hardening (migration 0065) — same class
  // of bug as 0042 above (journal can record "applied" without every
  // statement actually landing). This one guards payment/shipping-critical
  // tables, so it gets the self-heal treatment even though only one prior
  // incident (0042) has been confirmed in production so far.
  await client.unsafe(`
    CREATE TABLE IF NOT EXISTS "shiprocket_webhook_events" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "payload_hash" varchar(64) NOT NULL UNIQUE,
      "awb_code" varchar(50),
      "event_type" varchar(100),
      "processed" boolean DEFAULT false NOT NULL,
      "processed_at" timestamp with time zone,
      "raw_payload" jsonb NOT NULL,
      "created_at" timestamp with time zone DEFAULT now() NOT NULL,
      "updated_at" timestamp with time zone DEFAULT now() NOT NULL
    );
  `);
  await client.unsafe(`
    CREATE INDEX IF NOT EXISTS "idx_sr_webhook_events_awb" ON "shiprocket_webhook_events" ("awb_code");
  `);
  await client.unsafe(`
    CREATE INDEX IF NOT EXISTS "idx_sr_webhook_events_created" ON "shiprocket_webhook_events" ("created_at");
  `);
  await client.unsafe(`
    ALTER TABLE "shiprocket_orders" ADD COLUMN IF NOT EXISTS "manifest_url" text;
  `);
  await client.unsafe(`
    ALTER TABLE "shiprocket_orders" ADD COLUMN IF NOT EXISTS "invoice_url" text;
  `);
  await client.unsafe(`
    ALTER TABLE "shiprocket_orders" ADD COLUMN IF NOT EXISTS "pickup_scheduled_at" timestamp with time zone;
  `);
  await client.unsafe(`
    CREATE INDEX IF NOT EXISTS "idx_transactions_status" ON "transactions" ("status");
  `);
  await client.unsafe(`
    CREATE INDEX IF NOT EXISTS "idx_transactions_created" ON "transactions" ("created_at");
  `);
  await client.unsafe(`
    CREATE INDEX IF NOT EXISTS "idx_cashfree_webhooks_event_type" ON "cashfree_webhooks" ("event_type");
  `);

  // Announcement bar (migration 0064) — same self-heal treatment; the live
  // announcement bar reads from this table on every homepage/layout render.
  await client.unsafe(`
    CREATE TABLE IF NOT EXISTS "announcement_items" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
      "message" varchar(255) NOT NULL,
      "link_url" text,
      "open_in_new_tab" boolean NOT NULL DEFAULT false,
      "is_active" boolean NOT NULL DEFAULT true,
      "sort_order" integer NOT NULL DEFAULT 0,
      "created_at" timestamp with time zone NOT NULL DEFAULT now(),
      "updated_at" timestamp with time zone NOT NULL DEFAULT now(),
      "deleted_at" timestamp with time zone
    );
  `);
  await client.unsafe(`
    CREATE INDEX IF NOT EXISTS "idx_announcement_items_active_order"
      ON "announcement_items" ("is_active", "sort_order");
  `);
  // First-boot seed only — see ANNOUNCEMENT_SEED_SQL for why the previous
  // unconditional INSERT … ON CONFLICT DO NOTHING multiplied rows every boot.
  await client.unsafe(ANNOUNCEMENT_SEED_SQL);

  // Enterprise marketing platform (migration 0034) — confirmed missing in
  // production on 2026-09-04: `coupons` had none of the columns 0034 adds
  // (name, category, is_stackable, stack_group, buy_x, get_y, metadata) and
  // `coupon_applicability` did not exist, while __drizzle_migrations listed
  // 0034 as applied. Every coupon read (`select().from(coupons)`) selects
  // those columns, so the admin coupon list returned [] (swallowed) and
  // CouponEngineService.findCouponByCode threw — which the cart caught and
  // silently dropped, so NO coupon ever applied at checkout. The whole file
  // is IF NOT EXISTS / ON CONFLICT DO NOTHING (verified), so re-running it
  // from source is exact and idempotent; reading the file rather than
  // inlining 249 lines keeps this in lock-step with the migration itself.
  const marketingMigration = join(migrationsFolder, '0034_marketing_platform.sql');
  if (existsSync(marketingMigration)) {
    await client.unsafe(readFileSync(marketingMigration, 'utf8'));
  }

  // Admin authentication / 2FA / device sessions (migration 0071).
  // Listed here as well because admin LOGIN itself reads these columns: a
  // skipped or partial journal would lock every administrator out of the panel,
  // which is the one failure with no in-app recovery path.
  await client.unsafe(`
    ALTER TABLE "admin_users" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'active' NOT NULL;
    ALTER TABLE "admin_users" ADD COLUMN IF NOT EXISTS "two_factor_status" varchar(20) DEFAULT 'required' NOT NULL;
    ALTER TABLE "admin_users" ADD COLUMN IF NOT EXISTS "totp_secret" text;
    ALTER TABLE "admin_users" ADD COLUMN IF NOT EXISTS "totp_enrolled_at" timestamptz;
    ALTER TABLE "admin_users" ADD COLUMN IF NOT EXISTS "password_changed_at" timestamptz;
    ALTER TABLE "admin_users" ADD COLUMN IF NOT EXISTS "security_version" integer DEFAULT 1 NOT NULL;
    ALTER TABLE "admin_sessions" ADD COLUMN IF NOT EXISTS "prev_token_hash" varchar(255);
    ALTER TABLE "admin_sessions" ADD COLUMN IF NOT EXISTS "rotated_at" timestamptz;
    ALTER TABLE "admin_sessions" ADD COLUMN IF NOT EXISTS "client_name" varchar(80);
    ALTER TABLE "admin_sessions" ADD COLUMN IF NOT EXISTS "client_os" varchar(80);
    ALTER TABLE "admin_sessions" ADD COLUMN IF NOT EXISTS "device_label" varchar(120);
    ALTER TABLE "admin_sessions" ADD COLUMN IF NOT EXISTS "last_activity_at" timestamptz DEFAULT now() NOT NULL;
    ALTER TABLE "admin_sessions" ADD COLUMN IF NOT EXISTS "mfa_verified_at" timestamptz;
    ALTER TABLE "admin_sessions" ADD COLUMN IF NOT EXISTS "step_up_verified_at" timestamptz;
    ALTER TABLE "admin_sessions" ADD COLUMN IF NOT EXISTS "revoke_reason" varchar(64);
    ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "actor_email" varchar(255);
    ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "actor_role" varchar(50);
    ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "target_admin_id" uuid;
    ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "request_id" varchar(64);
    ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "session_id" uuid;
    ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "outcome" varchar(16) DEFAULT 'success' NOT NULL;
  `);
  // INSERTs sessions.transport on every sign-in, so a skipped journal entry
  // would break every storefront and app login at once. The migration file is
  // idempotent (IF NOT EXISTS throughout), so re-applying it from source is
  // exact and keeps this in lock-step with the migration itself.
  const mobileMigration = join(migrationsFolder, '0076_mobile_sessions_device_tokens.sql');
  if (existsSync(mobileMigration)) {
    await client.unsafe(readFileSync(mobileMigration, 'utf8'));
  }

  // The editor loads translations on every page detail view (0037), while
  // publishing writes the snapshot columns (0070). Reapply their idempotent
  // source SQL after Drizzle so a previously skipped/partial journal cannot
  // keep turning normal CMS actions into database 500s.
  for (const migrationName of CRITICAL_CMS_MIGRATIONS) {
    const migration = join(migrationsFolder, migrationName);
    if (existsSync(migration)) {
      await client.unsafe(readFileSync(migration, 'utf8'));
    }
  }

  // Order creation inserts every mapped column, cod_fee included (0092). If
  // that migration were skipped by the journal watermark, checkout would stop
  // creating orders entirely, so the column is guaranteed here as well. Only
  // the DDL is repeated — the threshold update in 0092 is deliberately
  // one-off so it never overwrites a value an admin set later.
  await client.unsafe(`ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "cod_fee" numeric(12, 2) DEFAULT '0' NOT NULL;`);

  // Every invoice and credit-note read selects seller_snapshot (0094). A skipped
  // migration would turn every invoice download into a 500, so the column is
  // guaranteed here too. Only the DDL: the 0094 backfill reads the settings in
  // force at the time it runs and must never be replayed after they change.
  // A NULL snapshot is already reproduced under the legacy identity in code.
  await client.unsafe(`ALTER TABLE "invoices" ADD COLUMN IF NOT EXISTS "seller_snapshot" jsonb;`);
  await client.unsafe(`ALTER TABLE "credit_notes" ADD COLUMN IF NOT EXISTS "seller_snapshot" jsonb;`);

  // The admin request guard reads next_token_hash on EVERY authenticated admin
  // call (0098). If the journal watermark skipped that migration, every admin
  // request would fail and nobody could sign in to fix it, so the two columns
  // and their index are guaranteed here as well. Purely additive DDL.
  await client.unsafe(`ALTER TABLE "admin_sessions" ADD COLUMN IF NOT EXISTS "next_token_hash" varchar(255);`);
  await client.unsafe(`ALTER TABLE "admin_sessions" ADD COLUMN IF NOT EXISTS "next_issued_at" timestamp with time zone;`);
  await client.unsafe(`CREATE INDEX IF NOT EXISTS "idx_admin_sessions_next_token" ON "admin_sessions" USING btree ("next_token_hash");`);

  // Every slug change (products, categories, brands) and the public redirect
  // resolver read slug_history, which only 0031 created, and 0031 was skipped
  // by the production journal: renames could not record their old URL and the
  // resolver answered 500 (live, 2026-10-31). Same DDL as 0031 and 0096.
  await client.unsafe(`
    CREATE TABLE IF NOT EXISTS "slug_history" (
      "id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      "entity_type" varchar(50) NOT NULL,
      "entity_id" uuid NOT NULL,
      "slug" varchar(500) NOT NULL,
      "redirected_to" varchar(500),
      "created_at" timestamp with time zone NOT NULL DEFAULT now()
    );
  `);
  await client.unsafe(`CREATE INDEX IF NOT EXISTS "idx_slug_history_entity" ON "slug_history" ("entity_type", "entity_id");`);
  await client.unsafe(`CREATE INDEX IF NOT EXISTS "idx_slug_history_slug" ON "slug_history" ("slug");`);

  // The rest of 0031, which the production journal skipped as well. Without it
  // (live, 2026-11-24) the admin SEO dashboard answered 500 and the audit and
  // keyword tools could not work: seo_scores, seo_audit_log, seo_keywords and
  // seo_internal_links did not exist. (The redirects columns 0031 also adds
  // were already backfilled by 0090; the public resolver was not affected.)
  // 0031 is additive and idempotent (CREATE ... IF NOT EXISTS, ADD COLUMN IF
  // NOT EXISTS) and holds no data statements, so replaying it is safe.
  const seoEngine = join(migrationsFolder, SEO_ENGINE_MIGRATION);
  if (existsSync(seoEngine)) {
    await client.unsafe(tolerantDdl(readFileSync(seoEngine, 'utf8')));
  }
}

async function preMigrateSchema(client) {
  await client.unsafe("SET client_min_messages = 'WARNING';");

  // OTP schema self-heal. Migration 0082 exists on disk but is not in the
  // drizzle journal (journal ends at 0081), so drizzle tries to run it on
  // every boot. The migration's index predicate used now(), which Postgres
  // rejects. Repair here before drizzle runs so the corrected statements
  // can execute cleanly.
  await client.unsafe(`
    ALTER TABLE "otp_codes"
      ADD COLUMN IF NOT EXISTS "consumed_at"   timestamp with time zone,
      ADD COLUMN IF NOT EXISTS "max_attempts"  varchar(3) NOT NULL DEFAULT '5',
      ADD COLUMN IF NOT EXISTS "last_sent_at"  timestamp with time zone,
      ADD COLUMN IF NOT EXISTS "provider_message_id" varchar(255),
      ADD COLUMN IF NOT EXISTS "request_ip"    varchar(45),
      ADD COLUMN IF NOT EXISTS "user_agent"    varchar(255);
  `);
  await client.unsafe(`
    UPDATE "otp_codes"
       SET "consumed_at" = now()
     WHERE "consumed_at" IS NULL
       AND "expires_at" <= now();
  `);
  await client.unsafe(`
    DELETE FROM "otp_codes" t1
     USING "otp_codes" t2
     WHERE t1.id < t2.id
       AND t1."identifier" = t2."identifier"
       AND t1."type" = t2."type"
       AND t1."consumed_at" IS NULL
       AND t2."consumed_at" IS NULL;
  `);
  await client.unsafe(`
    DROP INDEX IF EXISTS "uq_otp_active";
  `);
  await client.unsafe(`
    CREATE UNIQUE INDEX IF NOT EXISTS "uq_otp_active"
      ON "otp_codes" ("identifier", "type")
      WHERE "consumed_at" IS NULL;
  `);
}

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is required to run migrations');
  }

  const migrationsFolder = resolveMigrationsFolder();
  if (!migrationsFolder) {
    throw new Error('Could not locate database/drizzle migrations folder');
  }

  // Deliberately NOT given a statement_timeout: index creation on a large
  // table legitimately runs for minutes, and a timeout here would abort a
  // migration halfway. application_name makes it identifiable in
  // pg_stat_activity so a long-running migration is not mistaken for a stuck
  // API query.
  const client = postgres(connectionString, {
    max: 1,
    connection: { application_name: 'khilona-migrate' },
  });
  const db = drizzle(client);

  // Self-heal schema BEFORE drizzle runs so a previously-failed migration
  // (e.g. 0082 whose index predicate used now()) cannot block every boot.
  // Runs first, is idempotent, and only touches the tables it cares about.
  console.log('[migrate] Pre-flight schema self-heal');
  await preMigrateSchema(client);

  console.log(`[migrate] Applying migrations from ${migrationsFolder}`);
  await migrate(db, { migrationsFolder });
  console.log('[migrate] Drizzle migrations complete');

  console.log('[migrate] Ensuring critical schema (brands + banners + cms pages + trusted brands)');
  await ensureCriticalSchema(client, migrationsFolder);
  console.log('[migrate] Critical schema ensure complete');

  await client.end();
}

if (require.main === module) {
  main().catch((err) => {
    console.error('[migrate] Migration failed:', err);
    process.exit(1);
  });
}

module.exports = {
  main,
  resolveMigrationsFolder,
  ensureCriticalSchema,
  ANNOUNCEMENT_SEED_SQL,
  CRITICAL_CMS_MIGRATIONS,
};
