import { afterEach, describe, expect, it, vi } from 'vitest';

/** Server-side reads must not hang a render forever when the API stalls. */
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.resetModules();
});

describe('apiFetch server read timeout', () => {
  it('rejects with a 504 ApiClientError when the API never answers', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
    const { apiFetch, ApiClientError, SERVER_READ_BUDGET_MS } = await import('../api-client');
    const p = apiFetch('/products/a-toy');
    const assertion = expect(p).rejects.toMatchObject({ status: 504, code: 'UPSTREAM_TIMEOUT' });
    // A timeout is retried once inside the budget; the read gives up when the
    // budget is spent, never later.
    await vi.advanceTimersByTimeAsync(SERVER_READ_BUDGET_MS + 1);
    await assertion;
    await expect(p).rejects.toBeInstanceOf(ApiClientError);
  });

  it('does not time out writes (an OTP send or an order must not be cut short)', async () => {
    vi.useFakeTimers();
    let resolve!: (r: Response) => void;
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((r) => (resolve = r))));
    const { apiFetch, SERVER_READ_TIMEOUT_MS } = await import('../api-client');
    const p = apiFetch('/orders', { method: 'POST', body: {} });
    await vi.advanceTimersByTimeAsync(SERVER_READ_TIMEOUT_MS * 2);
    resolve(new Response(JSON.stringify({ success: true, data: { ok: 1 } }), { status: 200 }));
    await expect(p).resolves.toMatchObject({ data: { ok: 1 } });
  });

  it('passes a normal response straight through', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ success: true, data: [1] }), { status: 200 })));
    const { apiFetch } = await import('../api-client');
    await expect(apiFetch('/categories')).resolves.toMatchObject({ data: [1] });
  });
});
