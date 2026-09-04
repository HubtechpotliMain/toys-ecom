import { describe, expect, it } from 'vitest';
import express from 'express';
import type { AddressInfo } from 'net';
import { compressionMiddleware } from '../src/common/middleware/compression.middleware';

/**
 * The compression middleware must never buffer a streaming response.
 *
 * The previous hand-rolled implementation replaced `res.write` with a function
 * that pushed chunks into an array and flushed only on `res.end`. The SSE
 * notification endpoint never calls `res.end` while a client is connected, so
 * subscribers received headers and then nothing at all — indefinitely — while
 * the buffer grew for the life of each connection. Every browser sends
 * `Accept-Encoding: gzip`, so the broken path was the only path.
 *
 * These tests exercise a real HTTP server so the assertion is about bytes
 * actually arriving on a socket, which is the only thing that would have caught
 * the original bug.
 */

function listen(app: express.Express): Promise<{ url: string; close: () => Promise<void> }> {
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo;
      resolve({
        url: `http://127.0.0.1:${port}`,
        close: () => new Promise<void>((done) => server.close(() => done())),
      });
    });
  });
}

/** Reads from a streaming response until `predicate` is satisfied or it times out. */
async function readUntil(
  res: Response,
  predicate: (acc: string) => boolean,
  timeoutMs = 3000,
): Promise<string> {
  const reader = res.body!.getReader();
  const decoder = new TextDecoder();
  let acc = '';
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const chunk = await Promise.race([
      reader.read(),
      new Promise<{ done: true; value: undefined }>((r) =>
        setTimeout(() => r({ done: true, value: undefined }), deadline - Date.now()),
      ),
    ]);
    if (chunk.done) break;
    acc += decoder.decode(chunk.value, { stream: true });
    if (predicate(acc)) break;
  }
  await reader.cancel().catch(() => undefined);
  return acc;
}

describe('compression middleware', () => {
  it('delivers SSE events before the response ends', async () => {
    const app = express();
    app.use(compressionMiddleware);
    app.get('/stream', (_req, res) => {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.flushHeaders();
      res.write('event: state\ndata: {"unreadCount":1}\n\n');
      // Deliberately never calls res.end() — this is exactly the shape of the
      // notifications endpoint, and the shape the old middleware broke.
    });
    const { url, close } = await listen(app);

    const res = await fetch(`${url}/stream`, { headers: { 'accept-encoding': 'gzip, br' } });
    const body = await readUntil(res, (acc) => acc.includes('unreadCount'));

    expect(res.headers.get('content-type')).toContain('text/event-stream');
    expect(res.headers.get('content-encoding')).toBeNull();
    expect(body).toContain('"unreadCount":1');
    await close();
  });

  it('does not compress a response marked no-transform', async () => {
    const app = express();
    app.use(compressionMiddleware);
    app.get('/raw', (_req, res) => {
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'no-transform');
      res.end(JSON.stringify({ padding: 'x'.repeat(4096) }));
    });
    const { url, close } = await listen(app);

    const res = await fetch(`${url}/raw`, { headers: { 'accept-encoding': 'gzip' } });
    expect(res.headers.get('content-encoding')).toBeNull();
    await close();
  });

  it('still compresses ordinary JSON above the threshold, and sets Vary', async () => {
    const app = express();
    app.use(compressionMiddleware);
    app.get('/json', (_req, res) => {
      res.json({ items: Array.from({ length: 500 }, (_, i) => ({ id: i, name: 'product' })) });
    });
    const { url, close } = await listen(app);

    const res = await fetch(`${url}/json`, { headers: { 'accept-encoding': 'gzip' } });
    // fetch transparently decodes, so assert on the negotiated headers.
    expect(res.headers.get('content-encoding')).toBe('gzip');
    // Without Vary, a shared cache can serve a gzipped body to a client that
    // never advertised gzip. The catalog controller sets s-maxage, so a shared
    // cache is genuinely in play here.
    expect(res.headers.get('vary')).toContain('Accept-Encoding');
    const body = (await res.json()) as { items: unknown[] };
    expect(body.items).toHaveLength(500);
    await close();
  });

  it('leaves small payloads uncompressed', async () => {
    const app = express();
    app.use(compressionMiddleware);
    app.get('/small', (_req, res) => res.json({ ok: true }));
    const { url, close } = await listen(app);

    const res = await fetch(`${url}/small`, { headers: { 'accept-encoding': 'gzip' } });
    expect(res.headers.get('content-encoding')).toBeNull();
    await close();
  });

  it('does not double-encode an already-encoded response', async () => {
    const app = express();
    app.use(compressionMiddleware);
    app.get('/pre', (_req, res) => {
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Content-Encoding', 'br');
      res.end('x'.repeat(4096));
    });
    const { url, close } = await listen(app);

    const res = await fetch(`${url}/pre`, { headers: { 'accept-encoding': 'gzip, br' } });
    expect(res.headers.get('content-encoding')).toBe('br');
    await close();
  });
});
