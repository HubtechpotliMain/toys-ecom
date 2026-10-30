import { Injectable, Logger } from '@nestjs/common';
import { AppConfigService } from '../../../../config/config.service';
import { RedisService } from '../../../../redis/redis.module';
import { CircuitBreaker } from '../circuit-breaker';
import { OutcomeUncertainError, ProviderRejectedError } from '../provider.types';

/** Hard ceiling per Amazon call so an admin request never hangs. */
const AMAZON_TIMEOUT_MS = 20_000;
/** Amazon documents a 1-hour LWA access-token lifetime; renew a few minutes early. */
const TOKEN_TTL_SECONDS = 55 * 60;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface AmazonRequest {
  method: 'GET' | 'POST' | 'PUT';
  path: string;
  query?: Record<string, string | undefined>;
  body?: unknown;
  /**
   * Retries for transient failures. Anything that creates something at Amazon
   * (purchaseShipment) must pass 0: replaying it could buy a second label.
   */
  retries?: number;
  /** True for calls that create or change state, so an ambiguous failure is flagged uncertain. */
  mutating?: boolean;
}

export interface AmazonResponse<T = Record<string, unknown>> {
  status: number;
  data: T;
  durationMs: number;
}

/** Amazon SP-API style error body: `{ errors: [{ code, message, details }] }`. */
function extractError(data: unknown): { code: string; message: string } | null {
  const errors = (data as { errors?: Array<{ code?: string; message?: string; details?: string }> } | null)?.errors;
  const first = Array.isArray(errors) ? errors[0] : undefined;
  if (!first) return null;
  return {
    code: first.code ?? 'AMAZON_ERROR',
    message: [first.message, first.details].filter(Boolean).join(' — ') || 'Amazon Shipping returned an error.',
  };
}

/**
 * The only place that talks HTTP to Amazon Shipping.
 *
 * Owns the Login-with-Amazon token (cached in Redis, shared across instances),
 * the timeout, retry policy, rate-limit handling and the circuit breaker.
 * Secrets never leave this class: they are not logged, and error messages are
 * built from Amazon's response, never from the request that carried them.
 */
@Injectable()
export class AmazonShippingClient {
  private readonly logger = new Logger(AmazonShippingClient.name);
  private readonly breaker = new CircuitBreaker(5, 30_000);
  private memToken: { value: string; expiresAt: number } | null = null;

  constructor(
    private readonly config: AppConfigService,
    private readonly redis: RedisService,
  ) {}

  private get cfg() {
    return this.config.amazonShipping;
  }

  /** Names of the missing variables — never their values. */
  missingConfig(): string[] {
    const c = this.cfg;
    const missing: string[] = [];
    if (!c.clientId) missing.push('AMAZON_SHIPPING_CLIENT_ID');
    if (!c.clientSecret) missing.push('AMAZON_SHIPPING_CLIENT_SECRET');
    if (!c.refreshToken) missing.push('AMAZON_SHIPPING_REFRESH_TOKEN');
    return missing;
  }

  get configured(): boolean {
    return this.missingConfig().length === 0;
  }

  get environment(): 'sandbox' | 'production' {
    return this.cfg.env;
  }

  get breakerState() {
    return this.breaker.state;
  }

  private tokenKey() {
    // Environment-scoped so a sandbox token can never be served for production.
    return `amazon-shipping:token:${this.cfg.env}`;
  }

  async getAccessToken(force = false): Promise<string> {
    if (!force) {
      if (this.memToken && this.memToken.expiresAt > Date.now()) return this.memToken.value;
      const cached = await this.redis.get(this.tokenKey()).catch(() => null);
      if (cached) {
        this.memToken = { value: cached, expiresAt: Date.now() + 60_000 };
        return cached;
      }
    }

    const missing = this.missingConfig();
    if (missing.length) {
      throw new ProviderRejectedError(
        `Amazon Shipping is not configured. Set ${missing.join(', ')} on the API service.`,
        'AMAZON_NOT_CONFIGURED',
      );
    }
    const { clientId, clientSecret, refreshToken, lwaUrl } = this.cfg;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), AMAZON_TIMEOUT_MS);
    let res: Response;
    try {
      res = await fetch(lwaUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: refreshToken!,
          client_id: clientId!,
          client_secret: clientSecret!,
        }).toString(),
        signal: controller.signal,
      });
    } catch (err) {
      throw new ProviderRejectedError(
        err instanceof Error && err.name === 'AbortError'
          ? 'Amazon login did not respond in time.'
          : 'Could not reach Amazon login.',
        'AMAZON_AUTH_NETWORK',
        true,
      );
    } finally {
      clearTimeout(timer);
    }

    const data = (await res.json().catch(() => ({}))) as { access_token?: string; error?: string; error_description?: string };
    if (!res.ok || !data.access_token) {
      // error_description is Amazon's text; the request body (secrets) is never echoed.
      throw new ProviderRejectedError(
        `Amazon rejected the API credentials${data.error ? ` (${data.error})` : ''}. Check the client id, client secret and refresh token, and that the app is authorised for this seller account.`,
        'AMAZON_AUTH_ERROR',
      );
    }
    this.memToken = { value: data.access_token, expiresAt: Date.now() + TOKEN_TTL_SECONDS * 1000 };
    await this.redis.set(this.tokenKey(), data.access_token, TOKEN_TTL_SECONDS).catch(() => undefined);
    return data.access_token;
  }

  async request<T = Record<string, unknown>>(req: AmazonRequest): Promise<AmazonResponse<T>> {
    const retries = req.retries ?? 2;
    if (!this.breaker.canPass()) {
      throw new ProviderRejectedError(
        `Amazon Shipping is temporarily unavailable (too many recent failures). Retrying in ~${this.breaker.retryInSeconds()}s.`,
        'AMAZON_CIRCUIT_OPEN',
        true,
      );
    }

    let lastErr: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const out = await this.once<T>(req);
        this.breaker.success();
        return out;
      } catch (err) {
        lastErr = err;
        const retryable = err instanceof ProviderRejectedError && err.retryable;
        // Only server-side/transport trouble trips the breaker; a 400 is our bad request.
        if (err instanceof OutcomeUncertainError || retryable) this.breaker.failure();
        if (!retryable || attempt === retries) throw err;
        const backoff = 500 * 2 ** attempt + Math.floor(Math.random() * 250);
        this.logger.warn(`AMAZON_RETRY ${req.method} ${req.path} attempt=${attempt + 1}/${retries} backoffMs=${backoff}`);
        await sleep(backoff);
      }
    }
    throw lastErr;
  }

  private async once<T>(req: AmazonRequest, reauthed = false): Promise<AmazonResponse<T>> {
    const token = await this.getAccessToken();
    const url = new URL(req.path, this.cfg.baseUrl);
    for (const [k, v] of Object.entries(req.query ?? {})) if (v !== undefined) url.searchParams.set(k, v);

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), AMAZON_TIMEOUT_MS);
    const started = Date.now();
    let res: Response;
    try {
      res = await fetch(url, {
        method: req.method,
        headers: {
          'x-amz-access-token': token,
          'x-amzn-shipping-business-id': this.cfg.businessId,
          ...(req.body === undefined ? {} : { 'Content-Type': 'application/json' }),
          Accept: 'application/json',
        },
        ...(req.body === undefined ? {} : { body: JSON.stringify(req.body) }),
        signal: controller.signal,
      });
    } catch (err) {
      const aborted = err instanceof Error && err.name === 'AbortError';
      // For a write, a timeout or dropped connection means Amazon MAY have acted.
      if (req.mutating) {
        throw new OutcomeUncertainError(
          aborted
            ? `Amazon did not respond within ${AMAZON_TIMEOUT_MS / 1000}s; the request may or may not have been processed.`
            : 'The connection to Amazon dropped mid-request; the request may or may not have been processed.',
          err,
        );
      }
      throw new ProviderRejectedError(
        aborted ? 'Amazon Shipping did not respond in time.' : 'Could not reach Amazon Shipping.',
        aborted ? 'AMAZON_TIMEOUT' : 'AMAZON_NETWORK',
        true,
      );
    } finally {
      clearTimeout(timer);
    }
    const durationMs = Date.now() - started;

    if (res.status === 401 && !reauthed) {
      this.memToken = null;
      await this.redis.del(this.tokenKey()).catch(() => undefined);
      await this.getAccessToken(true);
      return this.once<T>(req, true);
    }

    const data = (await res.json().catch(() => ({}))) as T;

    if (res.status === 429) {
      throw new ProviderRejectedError('Amazon Shipping rate limit reached (5 requests/second shared).', 'AMAZON_RATE_LIMIT', true);
    }
    if (res.status >= 500) {
      if (req.mutating) {
        // A 5xx on a purchase is ambiguous: the server may have committed before failing.
        throw new OutcomeUncertainError(`Amazon returned ${res.status} while processing the request; it may or may not have been completed.`);
      }
      throw new ProviderRejectedError(`Amazon Shipping returned ${res.status}.`, 'AMAZON_UPSTREAM_ERROR', true);
    }
    if (!res.ok) {
      const e = extractError(data);
      const code = e?.code ?? (res.status === 401 || res.status === 403 ? 'AMAZON_AUTH_ERROR' : 'AMAZON_BAD_REQUEST');
      throw new ProviderRejectedError(
        e?.message ??
          (res.status === 403
            ? 'Amazon refused access. The seller account may not have the Direct-to-Consumer Shipping role or India access yet.'
            : `Amazon Shipping rejected the request (${res.status}).`),
        code,
      );
    }
    return { status: res.status, data, durationMs };
  }
}
