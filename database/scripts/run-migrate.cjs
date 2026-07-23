/**
 * Production migration entrypoint (plain Node, no tsx).
 * Used by docker/Dockerfile.api on container boot.
 */
const { resolve } = require('path');
const { migrate } = require('drizzle-orm/postgres-js/migrator');
const { drizzle } = require('drizzle-orm/postgres-js');
const postgres = require('postgres');

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL is required to run migrations');
  }

  const client = postgres(connectionString, { max: 1 });
  const db = drizzle(client);
  const migrationsFolder = resolve(__dirname, '../drizzle');

  console.log(`[migrate] Applying migrations from ${migrationsFolder}`);
  await migrate(db, { migrationsFolder });
  console.log('[migrate] Migrations complete');
  await client.end();
}

main().catch((err) => {
  console.error('[migrate] Migration failed:', err);
  process.exit(1);
});
