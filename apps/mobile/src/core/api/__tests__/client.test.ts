import { api } from '../client';
import { ApiClientError } from '../errors';
import { tokenStore } from '@/core/auth/token-store';

type Handler = (url: string, init: RequestInit) => Response | Promise<Response> | Error;

function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', ...headers } });
}
const ok = (data: unknown) => json({ success: true, data, error: null });
const fail = (status: number, code: string, message: string, details?: unknown) => json({ success: false, data: null, error: { code, message, details } }, status);

const calls: { url: string; init: RequestInit }[] = [];
let handler: Handler = () => ok({});

beforeEach(() => {
  calls.length = 0;
  handler = () => ok({});
  globalThis.fetch = jest.fn(async (url: string, init: RequestInit) => {
    calls.push({ url: String(url), init });
    const res = handler(String(url), init);
    if (res instanceof Error) throw res;
    return res;
  }) as unknown as typeof fetch;
});

afterEach(async () => {
  await api.clearSession();
});

const headerOf = (i: number, name: string) => (calls[i]!.init.headers as Record<string, string>)[name];

describe('ApiClient — transport', () => {
  it('sends platform attribution and a guest id, never cookies', async () => {
    await api.get('/homepage');
    expect(calls[0]!.url).toBe('http://api.test/v1/homepage');
    expect(headerOf(0, 'x-client-platform')).toMatch(/ios|android/);
    expect(headerOf(0, 'x-app-version')).toMatch(/^1\.0\.0\+1$/);
    expect(headerOf(0, 'X-Guest-Id')).toMatch(/^guest_[0-9a-f-]{36}$/);
    expect(headerOf(0, 'Authorization')).toBeUndefined();
    expect(calls[0]!.init.credentials).toBe('omit');
  });

  it('attaches the bearer token once a session exists', async () => {
    await api.setSession({ accessToken: 'acc', refreshToken: 'ref', expiresIn: 900 });
    await api.get('/users/me');
    expect(headerOf(0, 'Authorization')).toBe('Bearer acc');
  });

  it('declares bearer transport on refresh and stores rotated tokens in SecureStore', async () => {
    await api.setSession({ accessToken: 'old', refreshToken: 'r1', expiresIn: 900 });
    handler = (url) => (url.endsWith('/auth/refresh') ? ok({ accessToken: 'new', refreshToken: 'r2', expiresIn: 900, refreshTtlMs: 1000, transport: 'bearer' }) : ok({}));
    expect(await api.refresh()).toBe(true);
    expect(headerOf(0, 'x-auth-transport')).toBe('bearer');
    expect(JSON.parse(calls[0]!.init.body as string)).toEqual({ refreshToken: 'r1' });
    const stored = await tokenStore.load();
    expect(stored?.refreshToken).toBe('r2');
    expect(stored?.accessToken).toBe('new');
  });
});

describe('ApiClient — 401 handling', () => {
  it('refreshes once and replays the request with the new token', async () => {
    await api.setSession({ accessToken: 'expired', refreshToken: 'r1', expiresIn: 900 });
    let meCalls = 0;
    handler = (url, init) => {
      if (url.endsWith('/auth/refresh')) return ok({ accessToken: 'fresh', refreshToken: 'r2', expiresIn: 900, refreshTtlMs: 1000, transport: 'bearer' });
      meCalls += 1;
      const auth = (init.headers as Record<string, string>)['Authorization'];
      return auth === 'Bearer fresh' ? ok({ id: 'u1' }) : fail(401, 'UNAUTHORIZED', 'expired');
    };
    const me = await api.get<{ id: string }>('/users/me');
    expect(me.id).toBe('u1');
    expect(meCalls).toBe(2);
  });

  it('clears the session when the refresh token itself is rejected', async () => {
    await api.setSession({ accessToken: 'expired', refreshToken: 'dead', expiresIn: 900 });
    handler = (url) => (url.endsWith('/auth/refresh') ? fail(401, 'UNAUTHORIZED', 'Refresh token reuse detected') : fail(401, 'UNAUTHORIZED', 'expired'));
    await expect(api.get('/users/me')).rejects.toMatchObject({ status: 401 });
    expect(api.isAuthenticated).toBe(false);
    expect(await tokenStore.load()).toBeNull();
  });

  it('keeps the session when refresh fails for network reasons (offline is not a logout)', async () => {
    await api.setSession({ accessToken: 'expired', refreshToken: 'r1', expiresIn: 900 });
    handler = (url) => (url.endsWith('/auth/refresh') ? new TypeError('Network request failed') : fail(401, 'UNAUTHORIZED', 'expired'));
    await expect(api.get('/users/me')).rejects.toBeInstanceOf(ApiClientError);
    expect(api.isAuthenticated).toBe(true);
  });

  it('single-flights concurrent refreshes', async () => {
    await api.setSession({ accessToken: 'expired', refreshToken: 'r1', expiresIn: 900 });
    let refreshes = 0;
    handler = (url, init) => {
      if (url.endsWith('/auth/refresh')) {
        refreshes += 1;
        return ok({ accessToken: 'fresh', refreshToken: 'r2', expiresIn: 900, refreshTtlMs: 1000, transport: 'bearer' });
      }
      return (init.headers as Record<string, string>)['Authorization'] === 'Bearer fresh' ? ok({}) : fail(401, 'UNAUTHORIZED', 'expired');
    };
    await Promise.all([api.get('/a'), api.get('/b'), api.get('/c')]);
    expect(refreshes).toBe(1);
  });
});

describe('ApiClient — retry and error rules', () => {
  it('retries idempotent GETs on network failure and surfaces a network error after the budget', async () => {
    handler = () => new TypeError('Network request failed');
    const err = (await api.get('/products').catch((e: unknown) => e)) as ApiClientError;
    expect(err).toBeInstanceOf(ApiClientError);
    expect(err.kind).toBe('network');
    expect(calls.length).toBe(4); // 1 + 3 retries
    expect(err.userMessage).toMatch(/offline/i);
  });

  it('never retries a POST automatically', async () => {
    handler = () => new TypeError('Network request failed');
    await expect(api.post('/cart/items', { variantId: 'v', quantity: 1 })).rejects.toBeInstanceOf(ApiClientError);
    expect(calls.length).toBe(1);
  });

  it('retries a POST that carries an idempotency key (order creation) after a dropped connection', async () => {
    let n = 0;
    handler = () => (++n === 1 ? new TypeError('Network request failed') : ok({ id: 'order-1' }));
    const res = await api.request<{ id: string }>('/checkout/orders', { method: 'POST', body: { idempotencyKey: 'k' }, retry: 'idempotent-key' });
    expect(res.id).toBe('order-1');
    expect(calls.length).toBe(2);
  });

  it('normalises validation errors and folds field details into the user message', async () => {
    handler = () => fail(400, 'VALIDATION_ERROR', 'Validation failed', [{ field: 'postalCode', message: 'must be a valid 6-digit Indian PIN code' }]);
    const err = (await api.post('/users/me/addresses', {}).catch((e: unknown) => e)) as ApiClientError;
    expect(err.status).toBe(400);
    expect(err.code).toBe('VALIDATION_ERROR');
    expect(err.userMessage).toMatch(/Postal Code: must be a valid 6-digit/);
  });

  it('hides raw 5xx messages behind a generic user message and exposes Retry-After on 429', async () => {
    handler = () => fail(500, 'INTERNAL_ERROR', 'relation "orders" does not exist');
    const err = (await api.post('/x', {}).catch((e: unknown) => e)) as ApiClientError;
    expect(err.userMessage).not.toMatch(/relation/);
    handler = () => json({ success: false, data: null, error: { code: 'RATE_LIMITED', message: 'Too many requests' } }, 429, { 'retry-after': '30' });
    const limited = (await api.post('/x', {}).catch((e: unknown) => e)) as ApiClientError;
    expect(limited.isRateLimited).toBe(true);
    expect(limited.retryAfterMs).toBe(30_000);
  });

  it('honours an external abort signal', async () => {
    const controller = new AbortController();
    handler = (_url, init) =>
      new Promise<Response>((resolve, reject) => {
        const t = setTimeout(() => resolve(ok({})), 200);
        init.signal?.addEventListener('abort', () => {
          clearTimeout(t);
          reject(new DOMException('Aborted', 'AbortError'));
        });
      });
    const p = api.get('/slow', { signal: controller.signal });
    controller.abort();
    const err = (await p.catch((e: unknown) => e)) as ApiClientError;
    expect(err.kind).toBe('aborted');
    expect(calls.length).toBe(1); // aborted requests are never retried
  });
});
