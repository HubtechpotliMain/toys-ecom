/**
 * Classifies a failed Anthropic call so a bulk run knows whether to retry,
 * skip the product, or stop everything.
 *
 * The SDK already retries 408/409/429/5xx (and 529 overloaded) twice with
 * backoff, honouring `retry-after`; an error that reaches us has survived
 * that. Permanent kinds (auth, billing) can never succeed on a retry, so the
 * whole run stops instead of burning through every product with the same error.
 */
export type ClaudeErrorKind =
  | 'rate_limit'
  | 'overloaded'
  | 'server'
  | 'timeout'
  | 'auth'
  | 'billing'
  | 'invalid_request'
  | 'spend_cap'
  | 'unknown';

export interface ClaudeErrorInfo {
  kind: ClaudeErrorKind;
  /** Retrying later may work. */
  retryable: boolean;
  /** Stop the whole run: no other product can succeed either. */
  permanent: boolean;
  /** Milliseconds from a `retry-after` header, when the API sent one. */
  retryAfterMs: number | null;
  /** Short text for the admin. Never contains the key. */
  message: string;
}

const CREDIT_PATTERN = /credit balance|insufficient (credit|funds)|billing|purchase credits|spend limit/i;

function header(err: unknown, name: string): string | null {
  const h = (err as { headers?: unknown })?.headers;
  if (!h) return null;
  if (typeof (h as Headers).get === 'function') return (h as Headers).get(name);
  const v = (h as Record<string, unknown>)[name];
  return typeof v === 'string' ? v : null;
}

function bodyType(err: unknown): string | null {
  const body = (err as { error?: { error?: { type?: unknown }; type?: unknown } })?.error;
  const t = body?.error?.type ?? body?.type;
  return typeof t === 'string' ? t : null;
}

export function classifyClaudeError(err: unknown): ClaudeErrorInfo {
  const status = Number((err as { status?: unknown })?.status ?? 0) || null;
  const type = bodyType(err);
  const raw = err instanceof Error ? err.message : String(err ?? 'Unknown error');
  const retryAfter = Number(header(err, 'retry-after'));
  const retryAfterMs = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : null;
  const base = { retryAfterMs, message: raw.slice(0, 300) };

  // Our own spend cap (ClaudeContentService.assertWithinBudget / the alt budget) answers 402.
  if (status === 402 || (status === null && /spend cap|budget reached/i.test(raw))) {
    return { kind: 'spend_cap', retryable: false, permanent: true, ...base };
  }
  if (CREDIT_PATTERN.test(raw) || type === 'billing_error') {
    return { kind: 'billing', retryable: false, permanent: true, ...base, message: 'Claude credit exhausted: add credit in the Anthropic console, then resume the run.' };
  }
  if (status === 401 || status === 403 || type === 'authentication_error' || type === 'permission_error') {
    return { kind: 'auth', retryable: false, permanent: true, ...base, message: 'Claude rejected the API key (check ANTHROPIC_API_KEY on Railway).' };
  }
  if (status === 429 || type === 'rate_limit_error') return { kind: 'rate_limit', retryable: true, permanent: false, ...base };
  if (status === 529 || type === 'overloaded_error') return { kind: 'overloaded', retryable: true, permanent: false, ...base };
  if (status !== null && status >= 500) return { kind: 'server', retryable: true, permanent: false, ...base };
  if (/timed? ?out|ETIMEDOUT|AbortError/i.test(raw) || (err as { name?: string })?.name === 'APIConnectionTimeoutError') {
    return { kind: 'timeout', retryable: true, permanent: false, ...base };
  }
  if (status === 400 || status === 413 || type === 'invalid_request_error') {
    return { kind: 'invalid_request', retryable: false, permanent: false, ...base };
  }
  return { kind: 'unknown', retryable: false, permanent: false, ...base };
}
