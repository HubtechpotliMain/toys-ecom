import type { AiProviderCode } from '../gateway/gateway.types';

export type AiErrorKind =
  | 'quota_daily'
  | 'quota'
  | 'billing'
  | 'rate_limit'
  | 'auth'
  | 'model_not_found'
  | 'overloaded'
  | 'timeout'
  | 'invalid_request'
  | 'unknown';

export interface AiErrorClass {
  kind: AiErrorKind;
  /** Worth another attempt within the same request (short backoff). */
  retryable: boolean;
  /** Provider-advised wait, when the message carries one. */
  retryAfterMs?: number;
  /** Quota/billing/auth: nothing will succeed until a human fixes it. */
  permanent: boolean;
  freeTier: boolean;
}

/** Parses "Please retry in 1h33m49.86s" (Gemini), "try again in 600ms" (OpenAI), "retryDelay: 30s". */
export function parseRetryAfterMs(msg: string): number | undefined {
  const m =
    msg.match(/(?:retry|try again) in\s+((?:\d+(?:\.\d+)?(?:ms|[hms])\s*)+)/i) ??
    msg.match(/retryDelay"?\s*[:=]\s*"?((?:\d+(?:\.\d+)?(?:ms|[hms])\s*)+)/i);
  if (!m?.[1]) return undefined;
  let ms = 0;
  for (const [, n, unit] of m[1].matchAll(/(\d+(?:\.\d+)?)(ms|[hms])/gi)) {
    ms += Number(n) * { h: 3_600_000, m: 60_000, s: 1_000, ms: 1 }[unit!.toLowerCase() as 'h' | 'm' | 's' | 'ms'];
  }
  return ms > 0 ? Math.round(ms) : undefined;
}

/**
 * Classify a provider failure from its (already sanitised) message. Only the
 * text is inspected — never request headers or keys.
 */
export function classifyAiError(err: unknown): AiErrorClass {
  const msg = err instanceof Error ? err.message : String(err);
  const retryAfterMs = parseRetryAfterMs(msg);
  const freeTier = /free[_ ]?tier/i.test(msg);
  const base = { retryAfterMs, freeTier };

  // A temporary rate limit must be recognised BEFORE the billing/quota checks: OpenAI's
  // rate-limit text for low usage tiers links to "billing" and "add a payment method". Matching
  // that bare word classified a passing 429 as a permanent billing failure, and the circuit
  // breaker then kept OpenAI paused for 20+ minutes (production, 2026-10-29).
  if (/exceeded your current quota|quota exceeded|resource_exhausted/i.test(msg)) {
    const daily = /per day|daily|PerDay/i.test(msg);
    return { kind: daily ? 'quota_daily' : 'quota', retryable: false, permanent: true, ...base };
  }
  // Anthropic: an exhausted prepaid balance arrives as a 400 invalid_request_error
  // ("Your credit balance is too low ..."): permanent, not a bad request.
  if (/credit balance is too low|purchase credits|billing_error/i.test(msg))
    return { kind: 'billing', retryable: false, permanent: true, ...base };
  if (/authentication_error|permission_error/i.test(msg))
    return { kind: 'auth', retryable: false, permanent: true, ...base };
  if (/overloaded_error|\b529\b/i.test(msg))
    return { kind: 'overloaded', retryable: true, permanent: false, ...base };
  if (/rate_limit_error/i.test(msg))
    return { kind: 'rate_limit', retryable: true, permanent: false, ...base };
  if (/rate limit reached|rate_limit_exceeded/i.test(msg) && !/insufficient_quota/i.test(msg))
    return { kind: 'rate_limit', retryable: true, permanent: false, ...base };
  if (/insufficient_quota|billing_hard_limit|billing hard limit|payment required|\b402\b/i.test(msg))
    return { kind: 'billing', retryable: false, permanent: true, ...base };
  if (/api key (not valid|invalid)|invalid api key|incorrect api key|permission[_ ]denied|unauthori[sz]ed|denied access|\b401\b|\b403\b/i.test(msg))
    return { kind: 'auth', retryable: false, permanent: true, ...base };
  if (/not found|no longer available|model_not_found|\b404\b/i.test(msg))
    return { kind: 'model_not_found', retryable: false, permanent: false, ...base };
  if (/rate limit|too many requests|\b429\b/i.test(msg))
    return { kind: 'rate_limit', retryable: true, permanent: false, ...base };
  if (/high demand|unavailable|overloaded|\b50[023]\b/i.test(msg))
    return { kind: 'overloaded', retryable: true, permanent: false, ...base };
  if (/timed out|timeout|ETIMEDOUT|ECONNRESET|socket hang up/i.test(msg))
    return { kind: 'timeout', retryable: true, permanent: false, ...base };
  if (/invalid[_ ]argument|bad request|\b400\b/i.test(msg))
    return { kind: 'invalid_request', retryable: false, permanent: false, ...base };
  return { kind: 'unknown', retryable: true, permanent: false, ...base };
}

/** Kept for existing call sites: true when retrying cannot help. */
export function isNonRetryableAiError(err: unknown): boolean {
  return !classifyAiError(err).retryable;
}

/** Exponential backoff with full-ish jitter, capped. attempt is 1-based. */
export function backoffDelayMs(attempt: number, rand: () => number = Math.random): number {
  const ceiling = Math.min(8_000, 500 * 2 ** (attempt - 1));
  return Math.round(ceiling * (0.5 + rand() * 0.5));
}

export function buildProviderOrder(
  preferred: AiProviderCode | undefined,
  defaultProvider: AiProviderCode,
  dbProviders: Array<{ code: string; priority: number; enabled: boolean }>,
): AiProviderCode[] {
  const order: AiProviderCode[] = [];
  const seen = new Set<string>();

  const push = (code: string | undefined) => {
    if (!code || seen.has(code)) return;
    seen.add(code);
    order.push(code as AiProviderCode);
  };

  push(preferred);
  for (const row of [...dbProviders].sort((a, b) => a.priority - b.priority)) {
    if (row.enabled) push(row.code);
  }
  push(defaultProvider);
  push('openai');
  push('gemini');
  push('stub');

  return order;
}
