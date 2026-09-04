import { drizzle } from 'drizzle-orm/postgres-js';
import { sql } from 'drizzle-orm';
import postgres from 'postgres';
import * as schema from './schema';

export type Database = ReturnType<typeof createDatabase>['db'];

export type DatabasePoolOptions = {
  max?: number;
  idleTimeout?: number;
  connectTimeout?: number;
  /** Identifies the process in pg_stat_activity. Set it per service. */
  applicationName?: string;
  /**
   * Disable prepared statements. Required behind a transaction-mode pooler
   * (PgBouncer, Supavisor): the pooler hands a different backend to each
   * transaction, so a statement prepared on one is missing on the next and
   * every query fails with "prepared statement does not exist".
   */
  disablePreparedStatements?: boolean;
};

function numberFromEnv(key: string, fallback: number): number {
  const raw = Number(process.env[key]);
  return Number.isFinite(raw) && raw > 0 ? raw : fallback;
}

/**
 * Opt-in per-query logging (`DATABASE_QUERY_LOG=1`). Prints one line per
 * statement with its wall time so a slow endpoint can be profiled by query
 * count and duration instead of guessed at. Off by default: it is a
 * console.log per query and belongs in a profiling session, not production.
 */
function queryLogger(): { logQuery(query: string, params: unknown[]): void } | undefined {
  if (process.env['DATABASE_QUERY_LOG'] !== '1') return undefined;
  let seq = 0;
  return {
    logQuery(query: string) {
      seq += 1;
      console.log(`[db-query #${seq} ${new Date().toISOString()}] ${query.replace(/\s+/g, ' ').slice(0, 220)}`);
    },
  };
}

export function createDatabase(connectionString: string, pool?: DatabasePoolOptions) {
  const max = pool?.max ?? numberFromEnv('DATABASE_POOL_MAX', 10);

  /**
   * A query with no ceiling holds its pool slot until it finishes or the
   * client dies. One unbounded scan can therefore take a connection out of a
   * pool of ten for minutes, and a handful of them stall the whole service.
   * 15s is far above any healthy request here and far below "the site is down".
   */
  const statementTimeoutMs = numberFromEnv('DATABASE_STATEMENT_TIMEOUT_MS', 15_000);

  /**
   * A transaction left open by a crashed handler keeps its locks — and the
   * checkout path takes row locks on inventory. Without this, one stuck
   * transaction blocks every subsequent purchase of the same variant until a
   * human intervenes.
   */
  const idleInTxTimeoutMs = numberFromEnv('DATABASE_IDLE_TX_TIMEOUT_MS', 10_000);

  /**
   * Railway's proxy drops long-lived TCP sessions. Without recycling, the pool
   * keeps handing out sockets the far end has already closed and requests fail
   * with a connection error that looks random. Recycling well inside that
   * window turns it into a silent reconnect.
   */
  const maxLifetimeSeconds = numberFromEnv('DATABASE_MAX_LIFETIME_SECONDS', 1_800);

  const usePooler =
    pool?.disablePreparedStatements ?? process.env['DATABASE_PGBOUNCER'] === 'true';

  const client = postgres(connectionString, {
    max,
    idle_timeout: pool?.idleTimeout ?? 20,
    connect_timeout: pool?.connectTimeout ?? 10,
    max_lifetime: maxLifetimeSeconds,
    // postgres.js defaults `prepare` to true. Harmless directly against
    // Postgres, fatal through a transaction-mode pooler — so make it a
    // deployment decision rather than something discovered in production.
    prepare: !usePooler,
    connection: {
      application_name:
        pool?.applicationName ?? process.env['SERVICE_NAME'] ?? 'khilona-api',
      statement_timeout: statementTimeoutMs,
      idle_in_transaction_session_timeout: idleInTxTimeoutMs,
    },
  });
  const db = drizzle(client, { schema, logger: queryLogger() });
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

export {
  withTransaction,
  withRetryableTransaction,
  isRetryableTransactionError,
  type DbTransaction,
  type RetryableTransactionOptions,
} from './lib/transactions';
export * from './lib/errors';
export * from './queries';
export * from './schema';
