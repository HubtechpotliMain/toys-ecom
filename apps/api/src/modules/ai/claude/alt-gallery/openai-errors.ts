import { classifyClaudeError, type ClaudeErrorInfo } from './claude-errors';

/**
 * Classifies a failed OpenAI call the same way claude-errors.ts classifies
 * Anthropic ones, so a bulk run knows whether to retry, skip, or stop.
 *
 * OpenAI reports exhausted credit and spend limits as 429 with
 * `error.type = insufficient_quota` and/or a billing `error.code`
 * (developers.openai.com/api/docs/guides/error-codes, checked 4 Dec 2026).
 * Those are permanent: retrying cannot restore access, so they stop a run
 * like an auth error does. Any other 429 is an ordinary rate limit.
 */
export type AiErrorInfo = ClaudeErrorInfo;

const BILLING_CODES = new Set([
  'insufficient_quota',
  'credit_balance_exhausted',
  'organization_spend_limit_exceeded',
  'project_spend_limit_exceeded',
  'api_key_spend_limit_exceeded',
  'organization_usage_limit_exceeded',
  'billing_hard_limit_reached',
  'billing_not_active',
]);

function field(err: unknown, name: 'code' | 'type'): string | null {
  const e = err as { [k: string]: unknown; error?: Record<string, unknown> };
  const v = e?.[name] ?? e?.error?.[name] ?? (e?.error?.error as Record<string, unknown> | undefined)?.[name];
  return typeof v === 'string' ? v : null;
}

function header(err: unknown, name: string): string | null {
  const h = (err as { headers?: unknown })?.headers;
  if (!h) return null;
  if (typeof (h as Headers).get === 'function') return (h as Headers).get(name);
  const v = (h as Record<string, unknown>)[name];
  return typeof v === 'string' ? v : null;
}

export function classifyOpenAiError(err: unknown): AiErrorInfo {
  const status = Number((err as { status?: unknown })?.status ?? 0) || null;
  const code = field(err, 'code');
  const type = field(err, 'type');
  const raw = (err instanceof Error ? err.message : String(err ?? 'Unknown error')).replace(/sk-[0-9A-Za-z_-]+/g, '<redacted>');
  const retryAfter = Number(header(err, 'retry-after'));
  const retryAfterMs = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : null;
  const base = { retryAfterMs, message: raw.slice(0, 300) };

  // Our own spend cap (assertWithinBudget / the alt budget) answers 402.
  if (status === 402 || (status === null && /spend cap|budget reached/i.test(raw))) {
    return { kind: 'spend_cap', retryable: false, permanent: true, ...base };
  }
  if ((code && BILLING_CODES.has(code)) || type === 'insufficient_quota' || /exceeded your current quota|credit balance|billing/i.test(raw)) {
    return { kind: 'billing', retryable: false, permanent: true, ...base, message: 'OpenAI credit exhausted or spend limit reached: add credit or raise the limit in the OpenAI dashboard, then resume.' };
  }
  if (status === 401 || status === 403 || code === 'invalid_api_key' || type === 'authentication_error') {
    return { kind: 'auth', retryable: false, permanent: true, ...base, message: 'OpenAI rejected the API key (check OPENAI_API_KEY on Railway).' };
  }
  if (status === 429) return { kind: 'rate_limit', retryable: true, permanent: false, ...base };
  if (status !== null && status >= 500) return { kind: 'server', retryable: true, permanent: false, ...base };
  const name = (err as { name?: string })?.name ?? '';
  if (name === 'APIConnectionTimeoutError' || /timed? ?out|ETIMEDOUT|AbortError/i.test(raw)) {
    return { kind: 'timeout', retryable: true, permanent: false, ...base };
  }
  if (name === 'APIConnectionError') return { kind: 'server', retryable: true, permanent: false, ...base };
  if (status === 400 || status === 404 || status === 413 || status === 422 || type === 'invalid_request_error') {
    return { kind: 'invalid_request', retryable: false, permanent: false, ...base };
  }
  return { kind: 'unknown', retryable: false, permanent: false, ...base };
}

/** One entry point for either provider. */
export function classifyAiError(provider: 'claude' | 'openai', err: unknown): AiErrorInfo {
  return provider === 'openai' ? classifyOpenAiError(err) : classifyClaudeError(err);
}
