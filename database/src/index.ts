import { drizzle } from 'drizzle-orm/postgres-js';
import { sql } from 'drizzle-orm';
import postgres from 'postgres';
import * as schema from './schema';

export type Database = ReturnType<typeof createDatabase>['db'];

export type DatabasePoolOptions = {
  max?: number;
  idleTimeout?: number;
  connectTimeout?: number;
};

export function createDatabase(connectionString: string, pool?: DatabasePoolOptions) {
  const envMax = Number(process.env['DATABASE_POOL_MAX']);
  const max = pool?.max ?? (Number.isFinite(envMax) && envMax > 0 ? envMax : 10);
  const client = postgres(connectionString, {
    max,
    idle_timeout: pool?.idleTimeout ?? 20,
    connect_timeout: pool?.connectTimeout ?? 10,
  });
  const db = drizzle(client, { schema });
  return { db, client };
}

export async function checkDatabaseHealth(
  db: Database,
): Promise<{ ok: boolean; latencyMs: number; error?: string }> {
  const start = Date.now();
  try {
    await db.execute(sql`SELECT 1`);
    return { ok: true, latencyMs: Date.now() - start };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - start,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export { withTransaction, type DbTransaction } from './lib/transactions';
export * from './lib/errors';
export * from './queries';
export * from './schema';
