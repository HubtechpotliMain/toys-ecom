/**
 * Production migration entrypoint (plain Node, no tsx).
 * Used by docker/Dockerfile.api and API start scripts on boot.
 *
 * Also ensures critical columns that newer code requires, so a skipped/partial
 * drizzle journal cannot leave production on a broken schema (e.g. brands.sort_order).
 */
const { resolve, join } = require('path');
const { existsSync } = require('fs');
const { migrate } = require('drizzle-orm/postgres-js/migrator');
const { drizzle } = require('drizzle-orm/postgres-js');
const postgres = require('postgres');

function resolveMigrationsFolder() {
  const candidates = [
    resolve(__dirname, '../drizzle'),
    resolve(process.cwd(), 'database/drizzle'),
    resolve(process.cwd(), '../database/drizzle'),
    resolve(process.cwd(), '../../database/drizzle'),
  ];
  return candidates.find((p) => existsSync(join(p, 'meta/_journal.json')));
}

async function ensureCriticalSchema(client) {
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
  await client.unsafe(`ALTER TABLE "page_versions" ADD COLUMN IF NOT EXISTS "blocks" jsonb DEFAULT '[]'::jsonb NOT NULL;`);
  await client.unsafe(`ALTER TABLE "page_versions" ADD COLUMN IF NOT EXISTS "status" varchar(30);`);
  await client.unsafe(`ALTER TABLE "page_versions" ADD COLUMN IF NOT EXISTS "meta_title" varchar(255);`);
  await client.unsafe(`ALTER TABLE "page_versions" ADD COLUMN IF NOT EXISTS "meta_description" text;`);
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

  const client = postgres(connectionString, { max: 1 });
  const db = drizzle(client);

  console.log(`[migrate] Applying migrations from ${migrationsFolder}`);
  await migrate(db, { migrationsFolder });
  console.log('[migrate] Drizzle migrations complete');

  console.log('[migrate] Ensuring critical schema (brands + banners + cms pages + trusted brands)');
  await ensureCriticalSchema(client);
  console.log('[migrate] Critical schema ensure complete');

  await client.end();
}

if (require.main === module) {
  main().catch((err) => {
    console.error('[migrate] Migration failed:', err);
    process.exit(1);
  });
}

module.exports = { main, resolveMigrationsFolder, ensureCriticalSchema };
