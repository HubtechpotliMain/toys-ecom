// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const forceExpired = vi.fn();
vi.mock('../session-manager', () => ({
  sessionManager: { forceExpired: (...args: unknown[]) => forceExpired(...args), isExpired: () => false },
}));

import { apiClient, ApiError, isPublicAuthPath } from '../api-client';
import { AUTH_UNAVAILABLE, SESSION_EXPIRED } from '../api/api-error';
import { getAdminAccessToken, useAdminAuthStore } from '../auth-store';
import { setAuthToken } from './access-token';
import {
  _resetSessionRefreshForTests,
  acquireAccessToken,
  refreshSession,
} from './session-refresh';

/** An unsigned JWT that expires `secondsFromNow` from now. Only `exp` is read client-side. */
function jwt(secondsFromNow: number, label = 't'): string {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const exp = Math.floor(Date.now() / 1000) + secondsFromNow;
  return `${b64({ alg: 'none' })}.${b64({ exp, label })}.sig`;
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const ok = (data: unknown) => json(200, { success: true, data });
const unauthorized = (message = 'Invalid or expired admin token') =>
  json(401, { success: false, data: null, error: { code: 'Unauthorized', message } });

interface Call {
  url: string;
  method: string;
  authorization: string | null;
  csrf: string | null;
}

/**
 * A scripted API. `refresh` and `api` are queues of responders; the last entry
 * repeats. Every call is recorded so a test can assert exactly what was sent.
 */
function mockApi(script: {
  refresh?: Array<() => Response | Promise<Response>>;
  api?: Array<(call: Call) => Response | Promise<Response>>;
}) {
  const calls: Call[] = [];
  const refreshQueue = [...(script.refresh ?? [])];
  const apiQueue = [...(script.api ?? [])];
  const next = <T,>(queue: T[]): T => (queue.length > 1 ? queue.shift()! : queue[0]!);

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers = new Headers(init?.headers);
    const call: Call = {
      url: String(input),
      method: (init?.method ?? 'GET').toUpperCase(),
      authorization: headers.get('authorization'),
      csrf: headers.get('x-csrf-token'),
    };
    calls.push(call);
    if (call.url.includes('/admin/auth/refresh')) return next(refreshQueue)();
    return next(apiQueue)(call);
  });
  vi.stubGlobal('fetch', fetchMock);
  return {
    calls,
    refreshCalls: () => calls.filter((c) => c.url.includes('/admin/auth/refresh')),
    apiCalls: () => calls.filter((c) => !c.url.includes('/admin/auth/refresh')),
  };
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  forceExpired.mockReset();
  _resetSessionRefreshForTests();
  useAdminAuthStore.setState({ accessToken: null });
  window.localStorage.clear();
  document.cookie = 'csrf_token=csrf-1; path=/';
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('access token storage', () => {
  it('keeps the token in memory and never writes it to browser storage', () => {
    const token = jwt(900);
    setAuthToken(token);

    expect(getAdminAccessToken()).toBe(token);
    expect(JSON.stringify({ ...window.localStorage })).not.toContain(token);
    expect(JSON.stringify({ ...window.sessionStorage })).not.toContain(token);
  });

  it('removes a token an earlier build left in localStorage', () => {
    window.localStorage.setItem('admin_access_token', 'legacy-token');
    setAuthToken(jwt(900));
    expect(window.localStorage.getItem('admin_access_token')).toBeNull();
  });

  it('does not treat a token found in localStorage as a session', () => {
    window.localStorage.setItem('admin_access_token', jwt(900));
    expect(getAdminAccessToken()).toBeNull();
  });
});

describe('refreshSession', () => {
  it('returns the new token and holds it in memory', async () => {
    const fresh = jwt(900, 'fresh');
    const api = mockApi({ refresh: [() => ok({ tokens: { accessToken: fresh } })] });

    expect(await refreshSession()).toEqual({ status: 'ok', token: fresh });
    expect(getAdminAccessToken()).toBe(fresh);
    expect(api.refreshCalls()).toHaveLength(1);
    expect(api.refreshCalls()[0]!.csrf).toBe('csrf-1');
  });

  it('reports a 401 from the server as rejected', async () => {
    mockApi({ refresh: [() => unauthorized('Admin session expired — sign in again.')] });
    expect(await refreshSession()).toEqual({ status: 'rejected' });
  });

  it('reports a network failure as unavailable, never as rejected', async () => {
    vi.useFakeTimers();
    const api = mockApi({
      refresh: [
        () => {
          throw new TypeError('Failed to fetch');
        },
      ],
    });

    const pending = refreshSession();
    await vi.runAllTimersAsync();
    const result = await pending;

    expect(result.status).toBe('unavailable');
    // It tried again before giving up, and gave up without ending the session.
    expect(api.refreshCalls()).toHaveLength(3);
  });

  it('reports a 502 during an API restart as unavailable', async () => {
    vi.useFakeTimers();
    mockApi({ refresh: [() => json(502, { success: false })] });

    const pending = refreshSession();
    await vi.runAllTimersAsync();
    expect((await pending).status).toBe('unavailable');
  });

  it('recovers when the server comes back between attempts', async () => {
    vi.useFakeTimers();
    const fresh = jwt(900, 'fresh');
    const api = mockApi({
      refresh: [() => json(503, {}), () => ok({ tokens: { accessToken: fresh } })],
    });

    const pending = refreshSession();
    await vi.runAllTimersAsync();

    expect(await pending).toEqual({ status: 'ok', token: fresh });
    expect(api.refreshCalls()).toHaveLength(2);
  });

  it('shares one refresh between concurrent callers', async () => {
    const fresh = jwt(900, 'fresh');
    const api = mockApi({
      refresh: [
        async () => {
          await flush();
          return ok({ tokens: { accessToken: fresh } });
        },
      ],
    });

    const results = await Promise.all(Array.from({ length: 10 }, () => refreshSession()));

    expect(results.every((r) => r.status === 'ok')).toBe(true);
    expect(api.refreshCalls()).toHaveLength(1);
  });

  it('holds a browser-wide lock while it refreshes', async () => {
    const order: string[] = [];
    const request = vi.fn(async (_name: string, _opts: unknown, fn: () => Promise<unknown>) => {
      order.push('lock-acquired');
      const result = await fn();
      order.push('lock-released');
      return result;
    });
    vi.stubGlobal('navigator', { ...navigator, locks: { request } });
    mockApi({
      refresh: [
        () => {
          order.push('refresh');
          return ok({ tokens: { accessToken: jwt(900) } });
        },
      ],
    });

    await refreshSession();

    expect(request).toHaveBeenCalledWith(
      'kj-admin-session-refresh',
      expect.anything(),
      expect.any(Function),
    );
    expect(order).toEqual(['lock-acquired', 'refresh', 'lock-released']);
  });

  it('uses a token another tab obtained while this tab waited for the lock', async () => {
    const stale = jwt(20, 'stale');
    const fromOtherTab = jwt(900, 'other-tab');
    setAuthToken(stale);
    vi.stubGlobal('navigator', {
      ...navigator,
      locks: {
        request: async (_n: string, _o: unknown, fn: () => Promise<unknown>) => {
          // The other tab finishes its refresh and shares the result first.
          setAuthToken(fromOtherTab);
          return fn();
        },
      },
    });
    const api = mockApi({ refresh: [() => ok({ tokens: { accessToken: jwt(900, 'mine') } })] });

    expect(await refreshSession()).toEqual({ status: 'ok', token: fromOtherTab });
    expect(api.refreshCalls()).toHaveLength(0);
  });

  it('still refreshes when another tab holds the lock for too long', async () => {
    vi.useFakeTimers();
    const fresh = jwt(900, 'fresh');
    vi.stubGlobal('navigator', {
      ...navigator,
      locks: {
        // A frozen tab: the lock is never granted, only aborted.
        request: (_n: string, opts: { signal: AbortSignal }) =>
          new Promise((_resolve, reject) => {
            opts.signal.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
          }),
      },
    });
    mockApi({ refresh: [() => ok({ tokens: { accessToken: fresh } })] });

    const pending = refreshSession();
    await vi.advanceTimersByTimeAsync(13_000);

    expect(await pending).toEqual({ status: 'ok', token: fresh });
  });
});

describe('acquireAccessToken', () => {
  it('reuses a token that is still comfortably valid', async () => {
    const token = jwt(600);
    setAuthToken(token);
    const api = mockApi({ refresh: [() => ok({ tokens: { accessToken: jwt(900) } })] });

    expect(await acquireAccessToken()).toEqual({ status: 'ok', token });
    expect(api.refreshCalls()).toHaveLength(0);
  });

  it('renews a token that is about to expire', async () => {
    setAuthToken(jwt(30));
    const fresh = jwt(900, 'fresh');
    mockApi({ refresh: [() => ok({ tokens: { accessToken: fresh } })] });

    expect(await acquireAccessToken()).toEqual({ status: 'ok', token: fresh });
  });

  it('restores a session after a browser restart, from the cookie alone', async () => {
    // Nothing in memory and nothing in storage: only the HttpOnly cookie,
    // which the browser attaches to the refresh call by itself.
    const fresh = jwt(900, 'restored');
    const api = mockApi({ refresh: [() => ok({ tokens: { accessToken: fresh } })] });

    expect(await acquireAccessToken()).toEqual({ status: 'ok', token: fresh });
    expect(api.refreshCalls()[0]!.authorization).toBeNull();
  });
});

describe('apiClient', () => {
  it('renews an expired access token and completes the request', async () => {
    setAuthToken(jwt(-60, 'expired'));
    const fresh = jwt(900, 'fresh');
    const api = mockApi({
      refresh: [() => ok({ tokens: { accessToken: fresh } })],
      api: [() => ok({ id: 'p1' })],
    });

    const res = await apiClient.get<{ id: string }>('/products/p1');

    expect(res.data).toEqual({ id: 'p1' });
    expect(api.refreshCalls()).toHaveLength(1);
    // The request itself was sent once, already carrying the new token.
    expect(api.apiCalls()).toHaveLength(1);
    expect(api.apiCalls()[0]!.authorization).toBe(`Bearer ${fresh}`);
    expect(forceExpired).not.toHaveBeenCalled();
  });

  it('coordinates one refresh for many simultaneous requests', async () => {
    setAuthToken(jwt(-60, 'expired'));
    const fresh = jwt(900, 'fresh');
    const api = mockApi({
      refresh: [
        async () => {
          await flush();
          return ok({ tokens: { accessToken: fresh } });
        },
      ],
      api: [(call) => ok({ url: call.url })],
    });

    await Promise.all(Array.from({ length: 12 }, (_, i) => apiClient.get(`/products/${i}`)));

    expect(api.refreshCalls()).toHaveLength(1);
    expect(api.apiCalls()).toHaveLength(12);
    expect(api.apiCalls().every((c) => c.authorization === `Bearer ${fresh}`)).toBe(true);
  });

  it('renews and retries once when the server rejects a token that looked valid', async () => {
    const looksValid = jwt(600, 'stale-privileges');
    setAuthToken(looksValid);
    const fresh = jwt(900, 'fresh');
    const api = mockApi({
      refresh: [() => ok({ tokens: { accessToken: fresh } })],
      api: [
        (call) =>
          call.authorization === `Bearer ${fresh}`
            ? ok({ saved: true })
            : unauthorized('Admin credentials changed — refreshing session'),
      ],
    });

    const res = await apiClient.patch<{ saved: boolean }>('/products/p1', { name: 'Train set' });

    expect(res.data).toEqual({ saved: true });
    expect(api.apiCalls()).toHaveLength(2);
    expect(api.refreshCalls()).toHaveLength(1);
    expect(forceExpired).not.toHaveBeenCalled();
  });

  it('never loops: one retry, then the session is over', async () => {
    setAuthToken(jwt(600));
    const api = mockApi({
      refresh: [() => ok({ tokens: { accessToken: jwt(900, 'fresh') } })],
      api: [() => unauthorized()],
    });

    await expect(apiClient.get('/products')).rejects.toMatchObject({ code: SESSION_EXPIRED });
    await flush();

    expect(api.apiCalls()).toHaveLength(2);
    expect(api.refreshCalls()).toHaveLength(1);
    expect(forceExpired).toHaveBeenCalledTimes(1);
  });

  it('ends the session when the server rejects the refresh (revoked or expired)', async () => {
    setAuthToken(jwt(-60));
    const api = mockApi({
      refresh: [() => unauthorized('Admin session is no longer valid — sign in again.')],
      api: [() => ok({})],
    });

    await expect(apiClient.get('/products')).rejects.toMatchObject({ code: SESSION_EXPIRED });
    await flush();

    // Access denied: the request was never sent, and the user is asked to sign in.
    expect(api.apiCalls()).toHaveLength(0);
    expect(forceExpired).toHaveBeenCalledTimes(1);
  });

  it('keeps the admin signed in when the refresh cannot reach the server', async () => {
    vi.useFakeTimers();
    setAuthToken(jwt(-60));
    mockApi({
      refresh: [
        () => {
          throw new TypeError('Failed to fetch');
        },
      ],
      api: [() => ok({})],
    });

    const pending = apiClient.get('/products').catch((e: unknown) => e);
    await vi.runAllTimersAsync();
    const error = await pending;

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).code).toBe(AUTH_UNAVAILABLE);
    expect((error as ApiError).status).toBe(0);
    expect(forceExpired).not.toHaveBeenCalled();
  });

  it('recovers a lost CSRF cookie with one refresh instead of failing the save', async () => {
    setAuthToken(jwt(600));
    document.cookie = 'csrf_token=; path=/; max-age=0';
    const api = mockApi({
      refresh: [
        () => {
          // The refresh response re-issues the cookie.
          document.cookie = 'csrf_token=csrf-2; path=/';
          return ok({ tokens: { accessToken: jwt(900, 'fresh') } });
        },
      ],
      api: [
        (call) =>
          call.csrf === 'csrf-2'
            ? ok({ saved: true })
            : json(403, { success: false, error: { code: 'Forbidden', message: 'CSRF validation failed' } }),
      ],
    });

    const res = await apiClient.post<{ saved: boolean }>('/banners', { title: 'Diwali' });

    expect(res.data).toEqual({ saved: true });
    expect(api.apiCalls().map((c) => c.csrf)).toEqual([null, 'csrf-2']);
  });

  it('does not refresh or expire anything for a wrong password', async () => {
    const api = mockApi({
      refresh: [() => ok({ tokens: { accessToken: jwt(900) } })],
      api: [() => unauthorized('Invalid email, password, or verification code')],
    });

    await expect(
      apiClient.post('/auth/login', { email: 'a@b.c', password: 'nope' }),
    ).rejects.toMatchObject({ status: 401, message: 'Invalid email, password, or verification code' });
    await flush();

    expect(api.refreshCalls()).toHaveLength(0);
    expect(api.apiCalls()).toHaveLength(1);
    expect(forceExpired).not.toHaveBeenCalled();
  });
});

describe('isPublicAuthPath', () => {
  it('covers every sign-in, reset and invitation call', () => {
    for (const path of [
      '/auth/login',
      '/auth/refresh',
      '/auth/logout-cookie',
      '/auth/bootstrap/status',
      '/auth/mfa/verify',
      '/auth/mfa/recovery',
      '/auth/mfa/setup/start',
      '/auth/forgot-password',
      '/auth/reset-password',
      '/auth/invitation',
      '/auth/invitation/accept',
    ]) {
      expect(isPublicAuthPath(path), path).toBe(true);
    }
  });

  it('treats signed-in account calls as authenticated', () => {
    for (const path of [
      '/auth/me',
      '/auth/sessions',
      '/auth/change-password',
      '/auth/mfa/status',
      '/auth/mfa/recovery-codes/regenerate',
      '/auth/step-up',
      '/products',
    ]) {
      expect(isPublicAuthPath(path), path).toBe(false);
    }
  });
});
