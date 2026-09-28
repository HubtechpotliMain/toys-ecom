import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Client-side merge ownership.
 *
 * The bugs these cover are the ones that shipped: an inline
 * `fetch('/api/cart/merge')` that 404'd because that route does not exist in
 * the web app, and a per-component gate in `useAuth` that let all 19 of its
 * consumers fire their own merge on a single sign-in.
 */

const merge = vi.fn();
let guestId: string | null = 'guest-1';

vi.mock('@/lib/api', () => ({ cartApi: { merge: (...a: unknown[]) => merge(...a) } }));
vi.mock('@/lib/auth-client', () => ({ clientAuth: { getGuestId: () => guestId } }));

async function load() {
  vi.resetModules();
  return import('../cart-merge');
}

/** A deferred so a test can hold the request open and observe concurrent callers. */
function deferred<T>() {
  let resolve!: (v: T) => void;
  let reject!: (e: unknown) => void;
  const promise = new Promise<T>((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

beforeEach(() => {
  merge.mockReset();
  guestId = 'guest-1';
});

describe('mergeGuestCartOnce — request path', () => {
  it('goes through cartApi (i.e. the /api/proxy route), never a bare /api/cart/merge', async () => {
    const { mergeGuestCartOnce } = await load();
    merge.mockResolvedValue({ data: { id: 'c1', merge: { merged: true } } });

    const outcome = await mergeGuestCartOnce('u1');

    expect(merge).toHaveBeenCalledWith('guest-1', '');
    expect(outcome.status).toBe('merged');
  });

  it('skips entirely when the browser has no guest cart', async () => {
    const { mergeGuestCartOnce } = await load();
    guestId = null;

    const outcome = await mergeGuestCartOnce('u1');

    expect(merge).not.toHaveBeenCalled();
    expect(outcome).toEqual({ status: 'skipped', reason: 'no-guest-cart' });
  });
});

describe('mergeGuestCartOnce — deduplication', () => {
  it('collapses concurrent callers onto one request', async () => {
    const { mergeGuestCartOnce } = await load();
    const d = deferred<{ data: unknown }>();
    merge.mockReturnValue(d.promise);

    // Stands in for many useAuth consumers mounting at once.
    const callers = Array.from({ length: 19 }, () => mergeGuestCartOnce('u1'));
    d.resolve({ data: { id: 'c1' } });
    const outcomes = await Promise.all(callers);

    expect(merge).toHaveBeenCalledTimes(1);
    expect(outcomes.every((o) => o.status === 'merged')).toBe(true);
  });

  it('does not re-merge for a user already merged in this tab', async () => {
    const { mergeGuestCartOnce } = await load();
    merge.mockResolvedValue({ data: { id: 'c1' } });

    await mergeGuestCartOnce('u1');
    const second = await mergeGuestCartOnce('u1');

    expect(merge).toHaveBeenCalledTimes(1);
    expect(second).toEqual({ status: 'skipped', reason: 'already-merged' });
  });

  it('merges again for a different user after a sign-out reset', async () => {
    const { mergeGuestCartOnce, resetCartMergeState } = await load();
    merge.mockResolvedValue({ data: { id: 'c1' } });

    await mergeGuestCartOnce('u1');
    resetCartMergeState();
    await mergeGuestCartOnce('u2');

    expect(merge).toHaveBeenCalledTimes(2);
  });
});

describe('mergeGuestCartOnce — failure boundary', () => {
  it('reports failure instead of throwing, so a sign-in cannot fail on it', async () => {
    const { mergeGuestCartOnce } = await load();
    merge.mockRejectedValue(Object.assign(new Error('boom'), { status: 500 }));

    await expect(mergeGuestCartOnce('u1')).resolves.toMatchObject({ status: 'failed' });
  });

  it('a failed merge is retryable — it does not mark the user as done', async () => {
    const { mergeGuestCartOnce } = await load();
    merge.mockRejectedValueOnce(Object.assign(new Error('offline'), { status: 0 }));
    merge.mockResolvedValueOnce({ data: { id: 'c1' } });

    const first = await mergeGuestCartOnce('u1');
    const second = await mergeGuestCartOnce('u1');

    expect(first.status).toBe('failed');
    expect(second.status).toBe('merged');
    expect(merge).toHaveBeenCalledTimes(2);
  });

  it('leaves the guest cart alone on 401 so nothing is lost before a retry', async () => {
    const { mergeGuestCartOnce } = await load();
    merge.mockRejectedValue(Object.assign(new Error('unauthorized'), { status: 401 }));

    const outcome = await mergeGuestCartOnce('u1');

    expect(outcome.status).toBe('failed');
    // Still retryable: the session may simply not have propagated yet.
    merge.mockResolvedValue({ data: { id: 'c1' } });
    expect((await mergeGuestCartOnce('u1')).status).toBe('merged');
  });
});
