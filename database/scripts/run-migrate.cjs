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

  console.log('[migrate] Ensuring critical schema (brands.sort_order)');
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
