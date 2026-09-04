/**
 * Thin accessor over the optionally-installed Sentry SDK.
 *
 * `initObservability` called `Sentry.init` and nothing else — `captureException`
 * appeared exactly zero times in the codebase. The global HttpExceptionFilter
 * catches every exception before it can reach Sentry's own handlers, and
 * main.ts installs custom uncaughtException / unhandledRejection handlers that
 * only console.error, so Sentry's global hooks never fired either. The net
 * effect was no production error tracking at all despite the DSN being wired.
 *
 * The SDK is an optionalDependency, so everything here degrades to a no-op when
 * it is absent rather than throwing at import time.
 */

type SentryLike = {
  captureException: (err: unknown, hint?: Record<string, unknown>) => void;
  setUser?: (user: Record<string, unknown> | null) => void;
};

let sentry: SentryLike | null = null;

export function setSentryClient(client: SentryLike | null) {
  sentry = client;
}

export function isSentryEnabled() {
  return sentry !== null;
}

/** Sensitive keys that must never reach a third-party error tracker. */
const REDACT_KEYS = [
  'password',
  'token',
  'secret',
  'authorization',
  'cookie',
  'card',
  'cvv',
  'otp',
  'apikey',
  'api_key',
];

function redact(value: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(value)) {
    out[REDACT_KEYS.some((r) => k.toLowerCase().includes(r)) ? `${k}` : k] =
      REDACT_KEYS.some((r) => k.toLowerCase().includes(r)) ? '[redacted]' : v;
  }
  return out;
}

/**
 * Reports an exception, never throwing on the caller's behalf.
 *
 * Context is redacted before it leaves the process: an error report is not
 * worth leaking a token or a card number into a third-party system.
 */
export function captureException(error: unknown, context?: Record<string, unknown>) {
  if (!sentry) return;
  try {
    sentry.captureException(error, context ? { extra: redact(context) } : undefined);
  } catch {
    // Error reporting must never become a source of errors.
  }
}
