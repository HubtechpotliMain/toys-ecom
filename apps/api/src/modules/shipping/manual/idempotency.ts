import { BadRequestException, ConflictException, UnprocessableEntityException } from '@nestjs/common';
import { createHash } from 'crypto';
import { and, eq, lt, sql } from 'drizzle-orm';
import { idempotencyKeys, type DbTransaction, type createDatabase } from '@repo/database';

/**
 * Idempotency-Key for admin mutations. The client makes a UUID when a dialog
 * opens and sends it on every attempt; the first committed result is the only
 * one. The key row is inserted inside the mutation's own transaction, so a
 * concurrent duplicate blocks on the unique index until the first commits and
 * then reads its result — a double click can never record two events.
 */
export const IDEMPOTENCY_HEADER = 'idempotency-key';
const KEY_PATTERN = /^[A-Za-z0-9-]{8,100}$/;
export const IDEMPOTENCY_TTL_DAYS = 7;

export function requireIdempotencyKey(raw: string | string[] | undefined): string {
  const key = Array.isArray(raw) ? raw[0] : raw;
  if (!key || !KEY_PATTERN.test(key)) {
    throw new BadRequestException({
      code: 'IDEMPOTENCY_KEY_REQUIRED',
      message: 'Missing or invalid Idempotency-Key header. Reload the page and try again.',
    });
  }
  return key;
}

/** Stable JSON (sorted keys) so the same body always hashes the same. */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${stableStringify(v)}`).join(',')}}`;
}

export const requestHash = (route: string, body: unknown) =>
  createHash('sha256').update(`${route}\n${stableStringify(body)}`).digest('hex');

type Db = ReturnType<typeof createDatabase>['db'];

export interface IdempotentResult<T> {
  replay: boolean;
  result: T;
}

const isUniqueOn = (err: unknown, constraint: string) => {
  const e = err as { code?: string; constraint_name?: string; constraint?: string; cause?: { code?: string; constraint_name?: string; constraint?: string } };
  const c = e?.cause ?? e;
  return (c?.code === '23505' || e?.code === '23505') && (c?.constraint_name ?? c?.constraint ?? e?.constraint_name) === constraint;
};

/**
 * Runs `fn` in a transaction exactly once per (admin, key). A replay with the
 * same body returns the stored result; the same key with a different body is
 * refused, because it means the client reused a key for a different action.
 */
export async function runIdempotent<T extends Record<string, unknown>>(
  db: Db,
  args: { adminId: string; key: string; route: string; body: unknown },
  fn: (tx: DbTransaction) => Promise<T>,
): Promise<IdempotentResult<T>> {
  const hash = requestHash(args.route, args.body);
  const stored = await read(db, args.adminId, args.key);
  if (stored) return replayOf<T>(stored, args.route, hash);
  try {
    const result = await db.transaction(async (tx) => {
      await tx.insert(idempotencyKeys).values({ key: args.key, adminId: args.adminId, route: args.route, requestHash: hash });
      const out = await fn(tx);
      await tx
        .update(idempotencyKeys)
        .set({ responseJson: out, updatedAt: new Date() })
        .where(and(eq(idempotencyKeys.adminId, args.adminId), eq(idempotencyKeys.key, args.key)));
      return out;
    });
    return { replay: false, result };
  } catch (err) {
    if (!isUniqueOn(err, 'uq_idempotency_keys_admin_key')) throw err;
    const winner = await read(db, args.adminId, args.key);
    if (!winner) throw err;
    return replayOf<T>(winner, args.route, hash);
  }
}

async function read(db: Db, adminId: string, key: string) {
  const [row] = await db
    .select()
    .from(idempotencyKeys)
    .where(and(eq(idempotencyKeys.adminId, adminId), eq(idempotencyKeys.key, key)))
    .limit(1);
  return row ?? null;
}

function replayOf<T>(row: typeof idempotencyKeys.$inferSelect, route: string, hash: string): IdempotentResult<T> {
  if (row.route !== route || row.requestHash !== hash) {
    throw new UnprocessableEntityException({
      code: 'IDEMPOTENCY_KEY_REUSED',
      message: 'This request key was already used for a different action. Close the dialog and try again.',
    });
  }
  if (row.responseJson === null || row.responseJson === undefined) {
    throw new ConflictException({ code: 'REQUEST_IN_PROGRESS', message: 'This update is already being saved. Wait a moment, then refresh.' });
  }
  return { replay: true, result: row.responseJson as T };
}

/** Read-only: the stored result for this key, or null when the key is unused. */
export async function peekIdempotent<T>(db: Db, args: { adminId: string; key: string; route: string; body: unknown }): Promise<IdempotentResult<T> | null> {
  const stored = await read(db, args.adminId, args.key);
  return stored ? replayOf<T>(stored, args.route, requestHash(args.route, args.body)) : null;
}

/** Housekeeping: keys older than the TTL can no longer be replayed. */
export function pruneIdempotencyKeys(db: Db, days = IDEMPOTENCY_TTL_DAYS) {
  return db.delete(idempotencyKeys).where(lt(idempotencyKeys.createdAt, sql`now() - (${days} * interval '1 day')`));
}

export { isUniqueOn };
