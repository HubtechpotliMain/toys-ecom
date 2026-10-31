import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * Server renders identify themselves to the API so its per-IP anonymous rate
 * limit does not throttle the whole storefront as one shopper. The key must
 * only ever be sent from the server.
 */

function stubFetch() {
  const calls: Headers[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (_url: string, init: RequestInit) => {
      calls.push(new Headers(init.headers));
      return new Response(JSON.stringify({ success: true, data: {} }), { status: 200 });
    }),
  );
  return calls;
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('apiFetch render key', () => {
  it('sends the key on a server-side request when configured', async () => {
    vi.stubEnv('STOREFRONT_RENDER_KEY', 'k'.repeat(48));
    const calls = stubFetch();
    const { apiFetch } = await import('../api-client');
    await apiFetch('/products/a-toy');
    expect(calls[0]?.get('X-Storefront-Render-Key')).toBe('k'.repeat(48));
  });

  it('sends nothing when the key is not configured', async () => {
    vi.stubEnv('STOREFRONT_RENDER_KEY', '');
    const calls = stubFetch();
    const { apiFetch } = await import('../api-client');
    await apiFetch('/products/a-toy');
    expect(calls[0]?.has('X-Storefront-Render-Key')).toBe(false);
  });

  it('never sends the key on a write (the login server action posts OTP sends)', async () => {
    vi.stubEnv('STOREFRONT_RENDER_KEY', 'k'.repeat(48));
    const calls = stubFetch();
    const { apiFetch } = await import('../api-client');
    await apiFetch('/auth/otp/send', { method: 'POST', body: { phone: 'x' } });
    expect(calls[0]?.has('X-Storefront-Render-Key')).toBe(false);
  });

  it('never sends the key from a browser', async () => {
    vi.stubEnv('STOREFRONT_RENDER_KEY', 'k'.repeat(48));
    vi.stubGlobal('window', { location: { origin: 'https://www.khilonajunction.com' } });
    const calls = stubFetch();
    const { apiFetch } = await import('../api-client');
    await apiFetch('/products/a-toy');
    expect(calls[0]?.has('X-Storefront-Render-Key')).toBe(false);
  });
});
