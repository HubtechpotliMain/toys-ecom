import type { ExtractTablesWithRelations } from 'drizzle-orm';
import type { PgTransaction } from 'drizzle-orm/pg-core';
import type { PostgresJsQueryResultHKT } from 'drizzle-orm/postgres-js';
import type { Database } from '../index';
import * as schema from '../schema';

export type DbTransaction = PgTransaction<
  PostgresJsQueryResultHKT,
  typeof schema,
  ExtractTablesWithRelations<typeof schema>
>;

export async function withTransaction<T>(
  db: Database,
  fn: (tx: DbTransaction) => Promise<T>,
): Promise<T> {
  return db.transaction(fn);
}

/**
 * Postgres SQLSTATEs that mean "this transaction lost a race, try again".
 *
 * 40P01 deadlock_detected  — two transactions each hold a lock the other wants
 * 40001 serialization_failure — the transaction could not be serialised
 *
 * Both are Postgres explicitly telling the client to retry. Neither indicates
 * a bug in the statement itself, and neither leaves partial work behind: the
 * whole transaction is rolled back before the error surfaces.
 */
const RETRYABLE_SQLSTATES = new Set(['40P01', '40001']);

/** Drizzle wraps driver errors, so the SQLSTATE can be one or two levels down. */
function sqlState(err: unknown): string | undefined {
  let current: unknown = err;
  for (let depth = 0; depth < 4 && current; depth++) {
    const code = (current as { code?: unknown }).code;
    if (typeof code === 'string') return code;
    current = (current as { cause?: unknown }).cause;
  }
  return undefined;
}

export function isRetryableTransactionError(err: unknown): boolean {
  const code = sqlState(err);
  return code !== undefined && RETRYABLE_SQLSTATES.has(code);
}

export interface RetryableTransactionOptions {
  /** Total attempts including the first. */
  attempts?: number;
  /** Base backoff; each retry waits this doubled, plus jitter. */
  baseDelayMs?: number;
  /** Called before each retry — useful for logging without coupling this to a logger. */
  onRetry?: (attempt: number, err: unknown) => void;
}

/**
 * Runs a transaction, retrying only when Postgres says the transaction lost a
 * race.
 *
 * This is a companion to deterministic lock ordering, not a substitute for it.
 * Consistent ordering is what makes deadlocks rare; this handles the residue —
 * two orders touching the same variants from genuinely different code paths,
 * or a serialization failure under load. Retrying without fixing ordering just
 * hides a design problem behind latency.
 *
 * Safe because a rolled-back transaction leaves nothing behind, and because the
 * callers that use it re-check their idempotency key inside the transaction, so
 * a retry cannot duplicate an order.
 *
 * Jitter matters: without it, two transactions that deadlocked together back
 * off for the same interval and collide again on the retry.
 */
export async function withRetryableTransaction<T>(
  db: Database,
  fn: (tx: DbTransaction) => Promise<T>,
  options: RetryableTransactionOptions = {},
): Promise<T> {
  const attempts = options.attempts ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 50;

  let lastError: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await db.transaction(fn);
    } catch (err) {
      lastError = err;
      if (attempt === attempts || !isRetryableTransactionError(err)) throw err;
      options.onRetry?.(attempt, err);
      const backoff = baseDelayMs * 2 ** (attempt - 1);
      const jitter = Math.random() * baseDelayMs;
      await new Promise((resolve) => setTimeout(resolve, backoff + jitter));
    }
  }
  throw lastError;
}
