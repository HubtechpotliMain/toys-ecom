import type { Request, Response } from 'express';
import compression from 'compression';

/**
 * Response compression.
 *
 * This used to be a hand-rolled gzip middleware that replaced `res.write` with
 * a function pushing every chunk into an array and returning `true`, flushing
 * only inside `res.end`. That silently broke every streaming response in the
 * API:
 *
 *   - The SSE endpoint (notifications.controller.ts) calls `res.flushHeaders()`
 *     and then `res.write()` on an interval, and never calls `res.end` for the
 *     life of the connection. Every browser sends `Accept-Encoding: gzip`, so
 *     the middleware always engaged, and every event accumulated in a buffer
 *     that was never sent. Clients received headers and then nothing, forever,
 *     while the buffer grew per connection.
 *   - Invoice PDF downloads were fully materialised in heap before being sent.
 *   - Backpressure was discarded (`write` always returned `true`), and the
 *     `encoding` / `callback` arguments of `write`/`end` were dropped.
 *   - No `Vary: Accept-Encoding` was set, so a shared cache in front of the API
 *     could serve a gzipped body to a client that never asked for one — and the
 *     catalog controller does set `s-maxage`, so a shared cache is intended.
 *
 * The `compression` package handles all of that correctly, including Brotli
 * when the client advertises it, and honours `res.flush()` so streaming works.
 */

/** Content types that must reach the client unbuffered, chunk by chunk. */
const STREAMING_TYPES = ['text/event-stream'];

const shouldCompress = (req: Request, res: Response): boolean => {
  const contentType = String(res.getHeader('content-type') ?? '');
  if (STREAMING_TYPES.some((type) => contentType.includes(type))) return false;

  // Lets a route opt out explicitly, and is also the standard signal to
  // intermediary proxies not to re-encode a streaming body.
  const cacheControl = String(res.getHeader('cache-control') ?? '');
  if (cacheControl.includes('no-transform')) return false;

  // Already encoded upstream (e.g. a proxied or pre-compressed asset).
  if (res.getHeader('content-encoding')) return false;

  return compression.filter(req, res);
};

export const compressionMiddleware = compression({
  // Below roughly one MTU, compression costs more CPU and latency than the
  // bytes it saves.
  threshold: 1024,
  filter: shouldCompress,
});
