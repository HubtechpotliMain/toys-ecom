import { Injectable, Logger } from '@nestjs/common';
import { AppConfigService } from '../../config/config.service';
import { RedisService } from '../../redis/redis.module';
import { ShiprocketException, classifyProviderMessage, type ShiprocketErrorCode } from './shiprocket-errors';

/** Hard ceiling on a single Shiprocket HTTP call, so an admin request never hangs. */
const SR_TIMEOUT_MS = 20_000;

/**
 * Shiprocket auth tokens are valid for ~240 hours (10 days) per Shiprocket's own
 * documentation. Cache for 228 hours (9.5 days) — under the real lifetime with a
 * safety margin, but nowhere near CACHE_TTL.MEDIUM's 5 minutes, which forced a
 * fresh /auth/login call roughly every 5 minutes on any Shiprocket-touching
 * request (needless load + real risk of Shiprocket rate-limiting/flagging
 * excessive logins from one API user).
 */
const SR_TOKEN_TTL_SECONDS = 228 * 60 * 60;

const TOKEN_KEY = 'shiprocket:token';
/** Guards the login call so a burst of concurrent requests mints one token, not N. */
const TOKEN_LOCK_KEY = 'shiprocket:token:lock';

export interface ShiprocketRequest {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** Taxonomy code to attribute a non-specific failure to (e.g. the calling operation). */
  errorCode?: ShiprocketErrorCode;
  /**
   * Retries for transient failures only. Writes that are not naturally
   * idempotent (order creation) pass 0 and handle reconciliation themselves.
   */
  retries?: number;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * The single place that talks HTTP to Shiprocket.
 *
 * Owns the credentials, the cached token, the timeout, the retry policy and the
 * translation of provider failures into the error taxonomy — so no caller can
 * accidentally retry a validation error, log a token, or hang forever.
 */
@Injectable()
export class ShiprocketClient {
  private readonly logger = new Logger(ShiprocketClient.name);

  constructor(
    private readonly config: AppConfigService,
    private readonly redis: RedisService,
  ) {}

  get baseUrl(): string {
    return this.config.shiprocket.baseUrl;
  }

  /** True when credentials are present. Never reveals what they are. */
  get configured(): boolean {
    const { email, password } = this.config.shiprocket;
    return Boolean(email && password);
  }

  async authenticate(force = false): Promise<string> {
    if (!force) {
      const cached = await this.redis.get(TOKEN_KEY);
      if (cached) return cached;
    }

    const { email, password } = this.config.shiprocket;
    if (!email || !password) {
      throw new ShiprocketException('SHIPROCKET_NOT_CONFIGURED', {
        message:
          'Shiprocket is not configured. Set SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD on the API service.',
      });
    }

    // Single-flight: whoever wins the lock logs in; everyone else waits briefly
    // for the token to land rather than firing their own /auth/login. Shiprocket
    // rate-limits logins, and a cold cache under load used to mint one token per
    // in-flight request.
    const gotLock = await this.acquireLock();
    if (!gotLock) {
      for (let i = 0; i < 20; i++) {
        await sleep(250);
        const cached = await this.redis.get(TOKEN_KEY);
        if (cached) return cached;
      }
    }

    try {
      const res = await this.rawFetch(`${this.baseUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = (await res.json().catch(() => ({}))) as { token?: string; message?: string };
      if (!data.token) {
        // Deliberately does not echo the request body — it holds the password.
        throw new ShiprocketException('SHIPROCKET_AUTH_ERROR', {
          message:
            'Shiprocket rejected the configured API credentials. Check SHIPROCKET_EMAIL / SHIPROCKET_PASSWORD and that the API user is active.',
          providerMessage: data.message,
        });
      }
      await this.redis.set(TOKEN_KEY, data.token, SR_TOKEN_TTL_SECONDS);
      return data.token;
    } finally {
      if (gotLock) await this.redis.del(TOKEN_LOCK_KEY).catch(() => undefined);
    }
  }

  private async acquireLock(): Promise<boolean> {
    // RedisService exposes only get/set/del, so this is a best-effort guard
    // rather than a true mutex: a lost race costs one extra login, never
    // correctness.
    const held = await this.redis.get(TOKEN_LOCK_KEY);
    if (held) return false;
    await this.redis.set(TOKEN_LOCK_KEY, '1', 30);
    return true;
  }

  /** Clears the cached token. Used after a 401 so the next call re-logs in. */
  async invalidateToken(): Promise<void> {
    await this.redis.del(TOKEN_KEY).catch(() => undefined);
  }

  private async rawFetch(url: string, opts: RequestInit): Promise<Response> {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), SR_TIMEOUT_MS);
    try {
      return await fetch(url, { ...opts, signal: controller.signal });
    } catch (err) {
      const aborted = err instanceof Error && err.name === 'AbortError';
      throw new ShiprocketException(aborted ? 'SHIPROCKET_TIMEOUT' : 'SHIPROCKET_NETWORK_ERROR', {
        message: aborted
          ? `Shiprocket did not respond within ${SR_TIMEOUT_MS / 1000}s.`
          : 'Could not reach Shiprocket.',
        providerMessage: err instanceof Error ? err.message : String(err),
      });
    } finally {
      clearTimeout(timer);
    }
  }

  /**
   * One authenticated Shiprocket call.
   *
   * Retries only what is genuinely transient (timeout, network, 429, 5xx) with
   * exponential backoff. A 4xx — a wrong pickup location, an invalid pincode,
   * malformed customer data — is returned to the caller immediately, because
   * repeating it only burns quota and delays the admin seeing the real problem.
   */
  async request<T = unknown>(path: string, req: ShiprocketRequest = {}): Promise<T> {
    const { method = 'GET', body, errorCode = 'SHIPROCKET_UPSTREAM_ERROR', retries = 2 } = req;
    let lastError: unknown;

    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await this.attempt<T>(path, method, body, errorCode);
      } catch (err) {
        lastError = err;
        const retryable = err instanceof ShiprocketException && err.retryable;
        if (!retryable || attempt === retries) throw err;
        const backoffMs = 500 * 2 ** attempt + Math.floor(Math.random() * 250);
        this.logger.warn(
          `SHIPROCKET_RETRY path=${path} attempt=${attempt + 1}/${retries} code=${
            (err as ShiprocketException).code
          } backoffMs=${backoffMs}`,
        );
        await sleep(backoffMs);
      }
    }
    throw lastError;
  }

  private async attempt<T>(
    path: string,
    method: string,
    body: unknown,
    errorCode: ShiprocketErrorCode,
    reauthed = false,
  ): Promise<T> {
    const token = await this.authenticate();
    const res = await this.rawFetch(`${this.baseUrl}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });

    if (res.status === 401 && !reauthed) {
      this.logger.warn(`SHIPROCKET_401 path=${path} — refreshing token and retrying once`);
      await this.invalidateToken();
      return this.attempt<T>(path, method, body, errorCode, true);
    }

    if (res.status === 429) {
      const retryAfter = res.headers.get('Retry-After') ?? '60';
      throw new ShiprocketException('SHIPROCKET_RATE_LIMIT', {
        message: `Shiprocket rate limit reached — retry after ${retryAfter}s.`,
      });
    }

    if (res.status >= 500) {
      throw new ShiprocketException('SHIPROCKET_UPSTREAM_ERROR', {
        message: `Shiprocket returned ${res.status}. This is a problem on Shiprocket's side.`,
      });
    }

    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;

    if (res.status === 401) {
      throw new ShiprocketException('SHIPROCKET_AUTH_ERROR', {
        message: 'Shiprocket rejected the API token.',
        providerMessage: typeof data.message === 'string' ? data.message : undefined,
      });
    }

    if (!res.ok) {
      const providerMessage =
        (typeof data.message === 'string' && data.message) ||
        (typeof data.error === 'string' && data.error) ||
        `Shiprocket returned ${res.status}`;
      throw new ShiprocketException(classifyProviderMessage(providerMessage, errorCode), {
        message: providerMessage,
        providerMessage,
      });
    }

    return data as T;
  }
}
