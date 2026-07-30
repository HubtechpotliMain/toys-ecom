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

  console.log('[migrate] Ensuring critical schema (brands + banner_slots)');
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
