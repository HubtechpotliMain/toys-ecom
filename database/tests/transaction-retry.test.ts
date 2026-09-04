import { describe, expect, it, vi } from 'vitest';
import {
  isRetryableTransactionError,
  withRetryableTransaction,
} from '../src/lib/transactions';
import type { Database } from '../src/index';
import type { DbTransaction } from '../src/lib/transactions';

/**
 * Deadlocks under concurrent checkout are the failure this guards. Two orders
 * containing the same two variants used to acquire their row locks in cart
 * order, so one of them was killed by Postgres with 40P01 and the customer saw
 * a 500. Deterministic lock ordering (in InventoryService.reserveStockBatch)
 * makes that rare; this retry handles the residue.
 *
 * The retry is only safe because it is narrow. Anything other than "Postgres
 * told us to try again" must propagate untouched — retrying an insufficient
 * stock error, or a unique-violation on an idempotency key, would turn a clear
 * failure into a slow one.
 */

/** Postgres surfaces the SQLSTATE as `code`; drizzle wraps the driver error. */
function pgError(code: string, depth = 0): Error {
  const driver = Object.assign(new Error(`pg error ${code}`), { code });
  let err: Error = driver;
  for (let i = 0; i < depth; i++) {
    err = Object.assign(new Error('wrapped'), { cause: err });
  }
  return err;
}

function fakeDb(transaction: (fn: (tx: DbTransaction) => Promise<unknown>) => Promise<unknown>) {
  return { transaction } as unknown as Database;
}

describe('isRetryableTransactionError', () => {
  it('recognises deadlock_detected', () => {
    expect(isRetryableTransactionError(pgError('40P01'))).toBe(true);
  });

  it('recognises serialization_failure', () => {
    expect(isRetryableTransactionError(pgError('40001'))).toBe(true);
  });

  it('finds the SQLSTATE through drizzle’s wrapper', () => {
    expect(isRetryableTransactionError(pgError('40P01', 2))).toBe(true);
  });

  it('does not treat a unique violation as retryable', () => {
    // 23505 on orders.idempotency_key means the order already exists. Retrying
    // would just fail again, more slowly.
    expect(isRetryableTransactionError(pgError('23505'))).toBe(false);
  });

  it('does not treat an application error as retryable', () => {
    expect(isRetryableTransactionError(new Error('Insufficient stock to reserve'))).toBe(false);
    expect(isRetryableTransactionError(undefined)).toBe(false);
    expect(isRetryableTransactionError(null)).toBe(false);
  });
});

describe('withRetryableTransaction', () => {
  it('returns the result without retrying when the transaction succeeds', async () => {
    const run = vi.fn().mockResolvedValue('ok');
    const result = await withRetryableTransaction(fakeDb(run), async () => 'ok');
    expect(result).toBe('ok');
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('retries a deadlock and succeeds on the second attempt', async () => {
    let calls = 0;
    const db = fakeDb(async (fn) => {
      calls++;
      if (calls === 1) throw pgError('40P01');
      return fn({} as DbTransaction);
    });

    const onRetry = vi.fn();
    const result = await withRetryableTransaction(db, async () => 'reserved', {
      baseDelayMs: 0,
      onRetry,
    });

    expect(result).toBe('reserved');
    expect(calls).toBe(2);
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('gives up after the configured number of attempts', async () => {
    let calls = 0;
    const db = fakeDb(async () => {
      calls++;
      throw pgError('40P01');
    });

    await expect(
      withRetryableTransaction(db, async () => 'never', { attempts: 3, baseDelayMs: 0 }),
    ).rejects.toMatchObject({ code: '40P01' });
    expect(calls).toBe(3);
  });

  it('does not retry a business-rule failure', async () => {
    // Reserving more than is in stock is a real answer, not a lost race. A
    // retry here would hold a pool slot for three attempts to produce the same
    // 400 the caller was always going to get.
    let calls = 0;
    const db = fakeDb(async () => {
      calls++;
      throw new Error('Insufficient stock to reserve');
    });

    await expect(
      withRetryableTransaction(db, async () => 'never', { baseDelayMs: 0 }),
    ).rejects.toThrow('Insufficient stock to reserve');
    expect(calls).toBe(1);
  });

  it('backs off with jitter so two deadlocked transactions do not collide again', async () => {
    // Without jitter, both losers of a deadlock sleep the same interval and
    // re-collide on the retry, which is how a deadlock becomes a livelock.
    const delays: number[] = [];
    const timeout = vi
      .spyOn(globalThis, 'setTimeout')
      .mockImplementation(((fn: () => void, ms?: number) => {
        delays.push(ms ?? 0);
        fn();
        return 0 as unknown as ReturnType<typeof setTimeout>;
      }) as typeof setTimeout);

    try {
      let calls = 0;
      const db = fakeDb(async (fn) => {
        calls++;
        if (calls < 3) throw pgError('40001');
        return fn({} as DbTransaction);
      });
      await withRetryableTransaction(db, async () => 'ok', { attempts: 3, baseDelayMs: 50 });
    } finally {
      timeout.mockRestore();
    }

    expect(delays).toHaveLength(2);
    // attempt 1 -> [50,100), attempt 2 -> [100,150): growing, never identical.
    expect(delays[0]).toBeGreaterThanOrEqual(50);
    expect(delays[0]).toBeLessThan(100);
    expect(delays[1]).toBeGreaterThanOrEqual(100);
    expect(delays[1]).toBeLessThan(150);
  });
});
