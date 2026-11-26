'use client';

import { useEffect } from 'react';

/**
 * Catches errors thrown by the root layout itself (fonts, providers, etc.) — the one class of
 * error page-level error.tsx boundaries can't catch, since they render *inside* the root layout.
 * Must render its own <html>/<body>: this replaces the root layout entirely when it activates,
 * so it deliberately doesn't depend on anything that could itself be the thing that's broken.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[global-error]', error.digest ?? error.message, error);
  }, [error]);

  return (
    <html lang="en-IN">
      <body style={{ fontFamily: 'system-ui, sans-serif' }}>
        <div
          style={{
            minHeight: '100vh',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '1rem',
            padding: '2rem',
            textAlign: 'center',
          }}
        >
          <h1 style={{ fontSize: '1.5rem', fontWeight: 600 }}>Something went wrong</h1>
          <p style={{ color: '#6b7280', maxWidth: '28rem' }}>
            Khilona Junction couldn&apos;t load right now. Please try again.
          </p>
          {error.digest ? (
            <p style={{ fontSize: '0.75rem', color: '#9ca3af' }}>Reference: {error.digest}</p>
          ) : null}
          <button
            type="button"
            onClick={() => reset()}
            style={{
              padding: '0.625rem 1.5rem',
              borderRadius: '0.5rem',
              background: '#1d4ed8',
              color: '#fff',
              fontWeight: 600,
              border: 'none',
              cursor: 'pointer',
            }}
          >
            Try again
          </button>
        </div>
      </body>
    </html>
  );
}
