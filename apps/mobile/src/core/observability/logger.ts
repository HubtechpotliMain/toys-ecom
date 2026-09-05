import * as Sentry from '@sentry/react-native';
import { env } from '@/core/config/env';

type Level = 'debug' | 'info' | 'warn' | 'error';

const SENSITIVE_KEYS = /(token|password|secret|authorization|cookie|otp|code|email|phone|address|card)/i;

/** Strip anything that looks like a credential or PII before it leaves the device. */
export function redact(value: unknown, depth = 0): unknown {
  if (depth > 4) return '[depth]';
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => redact(v, depth + 1));
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SENSITIVE_KEYS.test(k) ? '[redacted]' : redact(v, depth + 1);
    }
    return out;
  }
  if (typeof value === 'string') {
    if (/^Bearer\s/i.test(value) || /^ey[A-Za-z0-9_-]{10,}\./.test(value)) return '[redacted]';
    return value.length > 500 ? `${value.slice(0, 500)}…` : value;
  }
  return value;
}

function emit(level: Level, event: string, data?: Record<string, unknown>) {
  const safe = data ? (redact(data) as Record<string, unknown>) : undefined;
  if (!env.isProduction) {
    // eslint-disable-next-line no-console -- development-only structured log
    const fn = level === 'error' ? console.error : level === 'warn' ? console.warn : console.log;
    fn(`[${level}] ${event}`, safe ?? '');
  }
  if (level === 'warn' || level === 'error') {
    Sentry.addBreadcrumb({ category: 'app', level: level === 'warn' ? 'warning' : 'error', message: event, data: safe });
  }
}

/**
 * Minimal structured logger. Production builds send warnings/errors to Sentry
 * as breadcrumbs only; nothing is printed to the console (Hermes keeps
 * console output in memory).
 */
export const logger = {
  debug: (event: string, data?: Record<string, unknown>) => emit('debug', event, data),
  info: (event: string, data?: Record<string, unknown>) => emit('info', event, data),
  warn: (event: string, data?: Record<string, unknown>) => emit('warn', event, data),
  error: (event: string, err?: unknown, data?: Record<string, unknown>) => {
    emit('error', event, { ...(data ?? {}), message: err instanceof Error ? err.message : String(err ?? '') });
    if (err instanceof Error) Sentry.captureException(err, { extra: redact(data) as Record<string, unknown> });
  },
  breadcrumb: (category: string, message: string, data?: Record<string, unknown>) => {
    Sentry.addBreadcrumb({ category, message, data: redact(data) as Record<string, unknown>, level: 'info' });
  },
};
