const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/v1';

/** Send Core Web Vitals to Performance Platform (fire-and-forget) */
export async function reportWebVital(name: string, value: number, path?: string) {
  try {
    await fetch(`${API_URL}/performance/vitals`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, value, path }),
      keepalive: true,
    });
  } catch {
    /* non-blocking */
  }
}

export interface ClientErrorReport {
  message: string;
  stack?: string;
  source?: string;
  digest?: string;
  path?: string;
}

const MAX_ERRORS_PER_PAGE = 5;
let reportedErrors = 0;

/**
 * Report a browser-side failure (uncaught error, unhandled rejection, route
 * error boundary, hydration mismatch) to the API, which counts it, stores a
 * fingerprint and forwards it to Sentry when configured. Capped per page so a
 * render loop cannot turn into a request storm.
 */
export function reportClientError(report: ClientErrorReport) {
  if (typeof window === 'undefined') return;
  if (reportedErrors >= MAX_ERRORS_PER_PAGE) return;
  reportedErrors += 1;
  try {
    const body = JSON.stringify({
      message: String(report.message ?? 'Unknown error').slice(0, 500),
      stack: report.stack ? String(report.stack).slice(0, 2000) : undefined,
      source: report.source ?? 'window',
      digest: report.digest,
      path: report.path ?? window.location.pathname,
    });
    void fetch(`${API_URL}/performance/client-errors`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    /* reporting must never throw */
  }
}
