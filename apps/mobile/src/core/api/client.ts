import type { ApiResponse, AuthUser, RefreshResponse } from '@repo/types';
import { env } from '@/core/config/env';
import { tokenStore } from '@/core/auth/token-store';
import { guestId } from '@/core/auth/guest-id';
import { ApiClientError } from './errors';
import { BEARER_TRANSPORT_HEADERS, baseHeaders, getDeviceId } from './headers';
import { logger } from '@/core/observability/logger';

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  params?: Record<string, string | number | boolean | undefined | null>;
  headers?: Record<string, string>;
  signal?: AbortSignal;
  /** Overrides the default budget (10s; 25s for checkout/payments). */
  timeoutMs?: number;
  /**
   * `auto` (default): retry only idempotent methods. `never`: no automatic
   * retry (payments, cart writes). `idempotent-key`: the request carries an
   * idempotency key, so a network-level retry is safe (order creation).
   */
  retry?: 'auto' | 'never' | 'idempotent-key';
  /** Skip the Authorization header (auth endpoints). */
  anonymous?: boolean;
  /** Do not attempt a silent refresh on 401 (auth endpoints). */
  noRefresh?: boolean;
  /** Return raw bytes (invoice PDF). */
  raw?: boolean;
}

const DEFAULT_TIMEOUT_MS = 10_000;
const LONG_TIMEOUT_MS = 25_000;
const LONG_TIMEOUT_PREFIXES = ['/checkout/', '/payments/'];
const REFRESH_SKEW_MS = 30_000;
const MAX_RETRIES = 3;

type SessionListener = (state: { user: AuthUser | null; status: 'guest' | 'authenticated' }) => void;

/**
 * Production API client (docs/mobile/01-mobile-architecture.md §2, §5).
 *
 * One fetch wrapper for the whole app: base URL from config, Bearer auth from
 * SecureStore, guest id header, per-route timeouts, cancellation, retry only
 * where safe, single-flight refresh on 401, and one normalised error type.
 * No cookies are ever sent (`credentials: 'omit'`); the server never sets any
 * for bearer sessions either.
 */
class ApiClient {
  private accessToken: string | null = null;
  private accessExpiresAt = 0;
  private refreshToken: string | null = null;
  private user: AuthUser | null = null;
  private refreshInFlight: Promise<boolean> | null = null;
  private listeners = new Set<SessionListener>();
  private deviceIdPromise: Promise<string> | null = null;

  // ── Session state ─────────────────────────────────────────────────────────

  get currentUser() {
    return this.user;
  }

  get isAuthenticated() {
    return Boolean(this.refreshToken);
  }

  onSessionChange(listener: SessionListener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private emit() {
    const state = { user: this.user, status: this.isAuthenticated ? ('authenticated' as const) : ('guest' as const) };
    for (const l of this.listeners) l(state);
  }

  /** Cold start: restore from SecureStore without touching the network. */
  async restore(): Promise<{ user: AuthUser | null; hasSession: boolean }> {
    const stored = await tokenStore.load();
    if (!stored) {
      this.clearMemory();
      return { user: null, hasSession: false };
    }
    this.refreshToken = stored.refreshToken;
    this.accessToken = stored.accessToken;
    this.accessExpiresAt = stored.accessExpiresAt ?? 0;
    this.user = stored.user;
    this.emit();
    return { user: this.user, hasSession: true };
  }

  async setSession(input: { accessToken: string; refreshToken: string; expiresIn: number; user?: AuthUser | null }) {
    this.accessToken = input.accessToken;
    this.refreshToken = input.refreshToken;
    this.accessExpiresAt = Date.now() + input.expiresIn * 1000;
    if (input.user) this.user = input.user;
    await tokenStore.save({
      accessToken: input.accessToken,
      refreshToken: input.refreshToken,
      expiresInSeconds: input.expiresIn,
      user: input.user ?? this.user,
    });
    this.emit();
  }

  async setUser(user: AuthUser) {
    this.user = user;
    await tokenStore.saveUser(user);
    this.emit();
  }

  private clearMemory() {
    this.accessToken = null;
    this.refreshToken = null;
    this.accessExpiresAt = 0;
    this.user = null;
  }

  async clearSession() {
    this.clearMemory();
    await tokenStore.clear();
    this.emit();
  }

  /** Current refresh token (for logout / device unregister bodies). */
  peekRefreshToken() {
    return this.refreshToken;
  }

  // ── Refresh ───────────────────────────────────────────────────────────────

  /**
   * Single-flight: concurrent callers share one refresh. Returns false when
   * the session is definitively dead (server said 401) — network failures
   * keep the old tokens and resolve false without clearing the session.
   */
  async refresh(): Promise<boolean> {
    if (!this.refreshToken) return false;
    if (this.refreshInFlight) return this.refreshInFlight;
    this.refreshInFlight = this.doRefresh().finally(() => {
      this.refreshInFlight = null;
    });
    return this.refreshInFlight;
  }

  private async doRefresh(): Promise<boolean> {
    const token = this.refreshToken;
    if (!token) return false;
    try {
      const res = await this.request<RefreshResponse>('/auth/refresh', {
        method: 'POST',
        body: { refreshToken: token },
        headers: BEARER_TRANSPORT_HEADERS,
        anonymous: true,
        noRefresh: true,
        retry: 'never',
        timeoutMs: DEFAULT_TIMEOUT_MS,
      });
      await this.setSession({
        accessToken: res.accessToken,
        refreshToken: res.refreshToken,
        expiresIn: res.expiresIn,
      });
      return true;
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 401) {
        logger.info('session.refresh.rejected', { code: err.code });
        await this.clearSession();
      } else {
        logger.warn('session.refresh.failed', { kind: err instanceof ApiClientError ? err.kind : 'unknown' });
      }
      return false;
    }
  }

  private async ensureFreshAccessToken(): Promise<string | null> {
    if (!this.refreshToken) return null;
    if (this.accessToken && Date.now() < this.accessExpiresAt - REFRESH_SKEW_MS) return this.accessToken;
    const ok = await this.refresh();
    return ok ? this.accessToken : this.accessToken; // stale token still tried when offline
  }

  // ── Request ───────────────────────────────────────────────────────────────

  private buildUrl(path: string, params?: RequestOptions['params']): string {
    const url = new URL(path.startsWith('http') ? path : `${env.apiUrl}${path.startsWith('/') ? '' : '/'}${path}`);
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v));
      }
    }
    return url.toString();
  }

  private timeoutFor(path: string, override?: number) {
    if (override) return override;
    return LONG_TIMEOUT_PREFIXES.some((p) => path.startsWith(p)) ? LONG_TIMEOUT_MS : DEFAULT_TIMEOUT_MS;
  }

  private canRetry(method: string, policy: RequestOptions['retry']) {
    if (policy === 'never') return false;
    if (policy === 'idempotent-key') return true;
    return method === 'GET' || method === 'HEAD';
  }

  async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const method = options.method ?? 'GET';
    const url = this.buildUrl(path, options.params);
    const timeoutMs = this.timeoutFor(path, options.timeoutMs);
    const retryable = this.canRetry(method, options.retry ?? 'auto');
    const deviceId = await (this.deviceIdPromise ??= getDeviceId());

    let attempt = 0;
    let refreshed = false;
     
    while (true) {
      attempt += 1;
      const headers: Record<string, string> = { ...baseHeaders(deviceId), ...(options.headers ?? {}) };
      if (options.body !== undefined && !options.raw) headers['Content-Type'] = 'application/json';
      if (!options.anonymous) {
        const token = await this.ensureFreshAccessToken();
        if (token) headers['Authorization'] = `Bearer ${token}`;
      }
      const guest = guestId.peek() ?? (await guestId.get());
      headers['X-Guest-Id'] = guest;

      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(new Error('timeout')), timeoutMs);
      const onOuterAbort = () => controller.abort(new Error('aborted'));
      options.signal?.addEventListener('abort', onOuterAbort, { once: true });

      const started = Date.now();
      let response: Response;
      try {
        response = await fetch(url, {
          method,
          headers,
          body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
          signal: controller.signal,
          credentials: 'omit',
          cache: 'no-store',
        });
      } catch (err) {
        clearTimeout(timer);
        options.signal?.removeEventListener('abort', onOuterAbort);
        const reason = (err as { message?: string })?.message ?? String(err);
        const isTimeout = controller.signal.aborted && reason === 'timeout';
        const isAborted = options.signal?.aborted ?? false;
        if (isAborted) throw new ApiClientError({ kind: 'aborted', message: 'aborted', path });
        const kind = isTimeout ? 'timeout' : 'network';
        logger.breadcrumb('http', `${method} ${path} ${kind}`, { attempt, ms: Date.now() - started });
        if (retryable && attempt <= MAX_RETRIES) {
          await sleep(backoff(attempt));
          continue;
        }
        throw new ApiClientError({ kind, message: kind === 'timeout' ? 'Request timed out' : 'Network request failed', path });
      }
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', onOuterAbort);
      // A caller that aborted while the response was in flight must not receive it.
      if (options.signal?.aborted) throw new ApiClientError({ kind: 'aborted', message: 'aborted', path });
      logger.breadcrumb('http', `${method} ${path} ${response.status}`, { ms: Date.now() - started });

      if (response.status === 401 && !options.noRefresh && !options.anonymous && !refreshed && this.refreshToken) {
        refreshed = true;
        const ok = await this.refresh();
        if (ok) continue; // replay once with the new token
      }

      if (options.raw) {
        if (!response.ok) throw ApiClientError.fromResponse(path, response.status, null, response.headers.get('retry-after'));
        return (await response.arrayBuffer()) as unknown as T;
      }

      let json: ApiResponse<T> | null = null;
      try {
        json = (await response.json()) as ApiResponse<T>;
      } catch {
        if (response.ok) throw new ApiClientError({ kind: 'parse', message: 'Invalid API response', status: response.status, path });
      }

      if (!response.ok || !json || !json.success) {
        const error = ApiClientError.fromResponse(path, response.status, json, response.headers.get('retry-after'));
        // 5xx on an idempotent request: retry with backoff.
        if (retryable && response.status >= 500 && attempt <= MAX_RETRIES) {
          await sleep(backoff(attempt));
          continue;
        }
        throw error;
      }
      return json.data as T;
    }
  }

  /** Same as request() but also returns pagination meta. */
  async requestWithMeta<T>(path: string, options: RequestOptions = {}): Promise<{ data: T; meta: ApiResponse<T>['meta'] }> {
    const method = options.method ?? 'GET';
    const url = this.buildUrl(path, options.params);
    const deviceId = await (this.deviceIdPromise ??= getDeviceId());
    const headers: Record<string, string> = { ...baseHeaders(deviceId), ...(options.headers ?? {}) };
    const token = options.anonymous ? null : await this.ensureFreshAccessToken();
    if (token) headers['Authorization'] = `Bearer ${token}`;
    headers['X-Guest-Id'] = guestId.peek() ?? (await guestId.get());
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(new Error('timeout')), this.timeoutFor(path, options.timeoutMs));
    options.signal?.addEventListener('abort', () => controller.abort(new Error('aborted')), { once: true });
    try {
      const response = await fetch(url, { method, headers, signal: controller.signal, credentials: 'omit', cache: 'no-store' });
      if (response.status === 401 && !options.noRefresh && this.refreshToken && (await this.refresh())) {
        return this.requestWithMeta<T>(path, { ...options, noRefresh: true });
      }
      const json = (await response.json().catch(() => null)) as ApiResponse<T> | null;
      if (!response.ok || !json?.success) throw ApiClientError.fromResponse(path, response.status, json, response.headers.get('retry-after'));
      return { data: json.data as T, meta: json.meta ?? null };
    } catch (err) {
      if (err instanceof ApiClientError) throw err;
      const aborted = options.signal?.aborted;
      throw new ApiClientError({ kind: aborted ? 'aborted' : controller.signal.aborted ? 'timeout' : 'network', message: String((err as Error)?.message ?? err), path });
    } finally {
      clearTimeout(timer);
    }
  }

  get<T>(path: string, options: Omit<RequestOptions, 'method' | 'body'> = {}) {
    return this.request<T>(path, { ...options, method: 'GET' });
  }

  post<T>(path: string, body?: unknown, options: Omit<RequestOptions, 'method' | 'body'> = {}) {
    return this.request<T>(path, { ...options, method: 'POST', body, retry: options.retry ?? 'never' });
  }

  patch<T>(path: string, body?: unknown, options: Omit<RequestOptions, 'method' | 'body'> = {}) {
    return this.request<T>(path, { ...options, method: 'PATCH', body, retry: options.retry ?? 'never' });
  }

  delete<T>(path: string, options: Omit<RequestOptions, 'method' | 'body'> = {}) {
    return this.request<T>(path, { ...options, method: 'DELETE', retry: options.retry ?? 'never' });
  }
}

function backoff(attempt: number) {
  const base = 300 * 2 ** (attempt - 1);
  return Math.min(2_400, base) + Math.floor(Math.random() * 150);
}

function sleep(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}

export const api = new ApiClient();
