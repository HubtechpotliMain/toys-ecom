import { reportClientError } from '@/lib/performance';

/**
 * Runs before the app hydrates (Next.js client instrumentation). Captures the
 * failures nothing else sees: uncaught errors (including React's minified
 * hydration errors such as #418), and unhandled promise rejections.
 */
if (typeof window !== 'undefined') {
  window.addEventListener('error', (event) => {
    const err = event.error as { message?: string; stack?: string } | undefined;
    reportClientError({
      message: err?.message ?? event.message ?? 'Uncaught error',
      stack: err?.stack,
      source: 'window.error',
    });
  });
  window.addEventListener('unhandledrejection', (event) => {
    const reason = event.reason as { message?: string; stack?: string } | string | undefined;
    reportClientError({
      message: typeof reason === 'string' ? reason : (reason?.message ?? 'Unhandled rejection'),
      stack: typeof reason === 'object' ? reason?.stack : undefined,
      source: 'unhandledrejection',
    });
  });
}
