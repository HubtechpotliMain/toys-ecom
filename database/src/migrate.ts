import { migrate } from 'drizzle-orm/postgres-js/migrator';
import { drizzle } from 'drizzle-orm/postgres-js';
import postgres from 'postgres';
import { resolve } from 'path';
import { getDatabaseUrl } from './load-env';

async function main() {
  const connectionString = getDatabaseUrl();

  const client = postgres(connectionString, { max: 1 });
  const db = drizzle(client);

  console.log('Running migrations...');
  // Use an absolute path so migrations work regardless of process CWD (local, CI, Railway, etc.).
  const migrationsFolder = resolve(__dirname, '../drizzle');
  await migrate(db, { migrationsFolder });
  console.log('Migrations complete.');
  await client.end();
}

main().catch((err) => {
  console.error('Migration failed:', err);
  process.exit(1);
});
