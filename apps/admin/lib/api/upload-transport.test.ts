// @vitest-environment jsdom
// @vitest-environment-options {"url": "https://admin.khilonajunction.com/products/new"}
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const forceExpired = vi.fn();
vi.mock('../session-manager', () => ({
  sessionManager: { forceExpired: (...args: unknown[]) => forceExpired(...args), isExpired: () => false },
}));

import { getAdminUploadBases, SAME_SITE_API_UPSTREAM } from '../api-base';
import { useAdminAuthStore } from '../auth-store';
import { setAuthToken } from '../auth/access-token';
import { _resetSessionRefreshForTests } from '../auth/session-refresh';
import { uploadMediaWithProgress } from '../media-upload';
import { mediaApi, ordersApi } from './index';
import { AUTH_UNAVAILABLE, SESSION_EXPIRED } from './api-error';
import { _resetUploadRoutingForTests } from './transfer';
import { makeQueryClient } from '../query-client';
import { ApiError } from '../api-client';

function jwt(secondsFromNow: number, label = 't'): string {
  const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
  return `${b64({ alg: 'none' })}.${b64({ exp: Math.floor(Date.now() / 1000) + secondsFromNow, label })}.sig`;
}

interface UploadCall {
  url: string;
  authorization: string | undefined;
  csrf: string | undefined;
  withCredentials: boolean;
  fileName: string | undefined;
}

type UploadResponder = (call: UploadCall) => { status: number; body: unknown } | 'network-error';

let uploadCalls: UploadCall[] = [];
let uploadResponder: UploadResponder = () => ({ status: 200, body: {} });

/** Just enough XMLHttpRequest for a multipart POST. */
class FakeXhr {
  status = 0;
  responseText = '';
  withCredentials = false;
  timeout = 0;
  upload: { onprogress: ((e: ProgressEvent) => void) | null } = { onprogress: null };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  ontimeout: (() => void) | null = null;
  onabort: (() => void) | null = null;
  private url = '';
  private headers: Record<string, string> = {};

  open(_method: string, url: string) {
    this.url = url;
  }
  setRequestHeader(key: string, value: string) {
    this.headers[key.toLowerCase()] = value;
  }
  abort() {
    this.onabort?.();
  }
  send(form: FormData) {
    const file = form.get('file') as File | null;
    const call: UploadCall = {
      url: this.url,
      authorization: this.headers['authorization'],
      csrf: this.headers['x-csrf-token'],
      withCredentials: this.withCredentials,
      fileName: file?.name,
    };
    uploadCalls.push(call);
    queueMicrotask(() => {
      const result = uploadResponder(call);
      if (result === 'network-error') {
        this.onerror?.();
        return;
      }
      this.upload.onprogress?.({ lengthComputable: true, loaded: 50, total: 100 } as ProgressEvent);
      this.status = result.status;
      this.responseText = JSON.stringify(result.body);
      this.onload?.();
    });
  }
}

const uploaded = (id = 'asset-1') => ({
  status: 201,
  body: { success: true, data: { id, url: `https://images.example/${id}.webp` } },
});
const refused = (message: string) => ({
  status: 401,
  body: { success: false, data: null, error: { code: 'Unauthorized', message } },
});

let refreshCount = 0;
let refreshResponder: () => Response = () => new Response('{}', { status: 500 });

function refreshOk(token: string) {
  return () =>
    new Response(JSON.stringify({ success: true, data: { tokens: { accessToken: token } } }), {
      status: 200,
    });
}

const photo = () => new File([new Uint8Array([1, 2, 3])], 'wooden-train.png', { type: 'image/png' });
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

beforeEach(() => {
  uploadCalls = [];
  refreshCount = 0;
  forceExpired.mockReset();
  _resetSessionRefreshForTests();
  _resetUploadRoutingForTests();
  useAdminAuthStore.setState({ accessToken: null });
  document.cookie = 'csrf_token=csrf-1; path=/';
  vi.stubGlobal('XMLHttpRequest', FakeXhr);
  vi.stubGlobal(
    'fetch',
    vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).includes('/admin/auth/refresh')) {
        refreshCount += 1;
        return refreshResponder();
      }
      throw new Error(`unexpected fetch: ${String(input)}`);
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

describe('where uploads are sent', () => {
  it('never targets the bare Railway host from the admin domain', () => {
    // The session cookie is scoped to .khilonajunction.com; a *.railway.app
    // host is a different site and the browser will not send it.
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://toy-junction-production.up.railway.app/v1');

    const bases = getAdminUploadBases();

    expect(bases[0]).toBe(SAME_SITE_API_UPSTREAM);
    expect(bases.some((b) => b.includes('railway.app'))).toBe(false);
  });

  it('uses a configured API host when it is on the same site', () => {
    vi.stubEnv('NEXT_PUBLIC_API_URL', 'https://api.khilonajunction.com');
    expect(getAdminUploadBases()[0]).toBe('https://api.khilonajunction.com/v1');
  });

  it('always keeps the same-origin proxy as a fallback', () => {
    const bases = getAdminUploadBases();
    expect(bases[bases.length - 1]).toBe('/api/backend');
  });
});

describe('uploads through the central client', () => {
  it('uploads with the session cookie, the bearer token and the CSRF header', async () => {
    const token = jwt(600);
    setAuthToken(token);
    uploadResponder = () => uploaded();

    const result = await uploadMediaWithProgress(photo());

    expect(result).toMatchObject({ id: 'asset-1' });
    expect(uploadCalls).toHaveLength(1);
    expect(uploadCalls[0]).toMatchObject({
      url: 'https://api.khilonajunction.com/v1/admin/media/upload',
      authorization: `Bearer ${token}`,
      csrf: 'csrf-1',
      withCredentials: true,
      fileName: 'wooden-train.png',
    });
    expect(refreshCount).toBe(0);
  });

  it('renews an expired token BEFORE sending the file (upload after 20 idle minutes)', async () => {
    setAuthToken(jwt(-5 * 60, 'expired-5-minutes-ago'));
    const fresh = jwt(900, 'fresh');
    refreshResponder = refreshOk(fresh);
    uploadResponder = () => uploaded();

    await uploadMediaWithProgress(photo());

    expect(refreshCount).toBe(1);
    // The file crossed the network once, already authorised.
    expect(uploadCalls).toHaveLength(1);
    expect(uploadCalls[0]!.authorization).toBe(`Bearer ${fresh}`);
    expect(forceExpired).not.toHaveBeenCalled();
  });

  it('renews a token that would lapse during a long upload', async () => {
    setAuthToken(jwt(45, 'expires-in-45s'));
    const fresh = jwt(900, 'fresh');
    refreshResponder = refreshOk(fresh);
    uploadResponder = () => uploaded();

    await uploadMediaWithProgress(photo());

    expect(refreshCount).toBe(1);
    expect(uploadCalls[0]!.authorization).toBe(`Bearer ${fresh}`);
  });

  it('refreshes and retries once when the server rejects the token mid-flight', async () => {
    setAuthToken(jwt(600, 'looks-valid'));
    const fresh = jwt(900, 'fresh');
    refreshResponder = refreshOk(fresh);
    uploadResponder = (call) =>
      call.authorization === `Bearer ${fresh}` ? uploaded() : refused('Invalid or expired admin token');

    const result = await uploadMediaWithProgress(photo());

    expect(result).toMatchObject({ id: 'asset-1' });
    expect(uploadCalls).toHaveLength(2);
    // Same file both times, and exactly one stored: the API rejects a 401
    // before it reads the body, so the first attempt wrote nothing.
    expect(uploadCalls.map((c) => c.fileName)).toEqual(['wooden-train.png', 'wooden-train.png']);
    expect(forceExpired).not.toHaveBeenCalled();
  });

  it('falls back to the same-origin proxy when the upload host gets no session cookie', async () => {
    setAuthToken(jwt(600));
    uploadResponder = (call) =>
      call.url.startsWith('/api/backend') ? uploaded() : refused('Admin session cookie required');

    const result = await uploadMediaWithProgress(photo());

    expect(result).toMatchObject({ id: 'asset-1' });
    expect(uploadCalls.map((c) => c.url)).toEqual([
      'https://api.khilonajunction.com/v1/admin/media/upload',
      '/api/backend/admin/media/upload',
    ]);
    // A routing problem is not an expired session: no refresh, nobody signed out.
    expect(refreshCount).toBe(0);
    expect(forceExpired).not.toHaveBeenCalled();

    // Later uploads go straight to the host that works.
    await uploadMediaWithProgress(photo());
    expect(uploadCalls[2]!.url).toBe('/api/backend/admin/media/upload');
  });

  it('reports progress and finishes at 100', async () => {
    setAuthToken(jwt(600));
    uploadResponder = () => uploaded();
    const seen: number[] = [];

    await uploadMediaWithProgress(photo(), (pct) => seen.push(pct));

    expect(seen).toEqual([50, 100]);
  });

  it('signs out only when the session is really over', async () => {
    setAuthToken(jwt(600));
    refreshResponder = () => new Response('{}', { status: 401 });
    uploadResponder = () => refused('Admin session expired or revoked');

    await expect(uploadMediaWithProgress(photo())).rejects.toMatchObject({ code: SESSION_EXPIRED });
    await flush();

    expect(uploadCalls).toHaveLength(1);
    expect(forceExpired).toHaveBeenCalledTimes(1);
  });

  it('does not sign out or re-send the file when the network drops mid-upload', async () => {
    setAuthToken(jwt(600));
    uploadResponder = () => 'network-error';

    await expect(uploadMediaWithProgress(photo())).rejects.toMatchObject({
      code: 'NETWORK_ERROR',
      status: 0,
    });

    // Not retried: the server may already have stored the file.
    expect(uploadCalls).toHaveLength(1);
    expect(forceExpired).not.toHaveBeenCalled();
  });

  it('does not sign out when the token cannot be renewed because the server is down', async () => {
    vi.useFakeTimers();
    setAuthToken(jwt(-60));
    refreshResponder = () => new Response('bad gateway', { status: 502 });

    const pending = uploadMediaWithProgress(photo()).catch((e: unknown) => e);
    await vi.runAllTimersAsync();
    const error = (await pending) as ApiError;

    expect(error.code).toBe(AUTH_UNAVAILABLE);
    expect(uploadCalls).toHaveLength(0);
    expect(forceExpired).not.toHaveBeenCalled();
  });

  it('surfaces the server message for a rejected file without touching the session', async () => {
    setAuthToken(jwt(600));
    uploadResponder = () => ({
      status: 400,
      body: { success: false, error: { code: 'BadRequest', message: 'Unsupported file type' } },
    });

    await expect(uploadMediaWithProgress(photo())).rejects.toMatchObject({
      status: 400,
      message: 'Unsupported file type',
    });
    expect(forceExpired).not.toHaveBeenCalled();
  });
});

describe('every upload feature shares that transport', () => {
  it('mediaApi.upload (blog, banner, category, brand, CMS, media library) renews an expired token', async () => {
    setAuthToken(jwt(-20 * 60, 'expired-20-minutes-ago'));
    const fresh = jwt(900, 'fresh');
    refreshResponder = refreshOk(fresh);
    uploadResponder = () => uploaded('banner-1');

    const res = await mediaApi.upload(photo());

    // The envelope shape callers have always read.
    expect(res).toMatchObject({ success: true, data: { id: 'banner-1' } });
    expect(refreshCount).toBe(1);
    expect(uploadCalls[0]!.authorization).toBe(`Bearer ${fresh}`);
    expect(forceExpired).not.toHaveBeenCalled();
  });
});

describe('downloads', () => {
  it('renews an expired token before fetching an invoice PDF', async () => {
    setAuthToken(jwt(-60));
    const fresh = jwt(900, 'fresh');
    const seen: Array<string | null> = [];
    vi.stubGlobal(
      'fetch',
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        if (String(input).includes('/admin/auth/refresh')) return refreshOk(fresh)();
        seen.push(new Headers(init?.headers).get('authorization'));
        return new Response(new Blob(['%PDF-1.7']), { status: 200 });
      }),
    );

    const blob = await ordersApi.downloadInvoice('order-1');

    expect(blob.size).toBeGreaterThan(0);
    expect(seen).toEqual([`Bearer ${fresh}`]);
  });
});

describe('a failed request is not a sign-out', () => {
  it('does not end the session for a bare 401 inside a mutation', async () => {
    const client = makeQueryClient();
    const mutation = client.getMutationCache().build(client, {
      mutationFn: async () => {
        throw new ApiError('Upload failed (401)', 'UPLOAD_FAILED', 401);
      },
    });

    await mutation.execute(undefined).catch(() => undefined);
    await flush();

    expect(forceExpired).not.toHaveBeenCalled();
  });

  it('ends the session when the central client says it has expired', async () => {
    const client = makeQueryClient();
    const mutation = client.getMutationCache().build(client, {
      mutationFn: async () => {
        throw new ApiError('Session expired', SESSION_EXPIRED, 401);
      },
    });

    await mutation.execute(undefined).catch(() => undefined);
    await flush();

    expect(forceExpired).toHaveBeenCalled();
  });
});
