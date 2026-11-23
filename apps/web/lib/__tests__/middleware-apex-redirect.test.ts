import { describe, expect, it } from 'vitest';
import { NextRequest } from 'next/server';
import { middleware } from '../../middleware';

/**
 * On Vercel the bare domain was redirected to www by a domain setting. On
 * Cloudflare Workers the middleware does it, so the canonical host stays www.
 */
function visit(url: string) {
  const u = new URL(url);
  return middleware(new NextRequest(url, { headers: { host: u.host } }));
}

describe('bare-domain redirect', () => {
  it('sends khilonajunction.com to www with a permanent redirect, keeping path and query', async () => {
    const res = await visit('https://khilonajunction.com/products/wooden-train?ref=ad');
    expect(res.status).toBe(308);
    expect(res.headers.get('location')).toBe('https://www.khilonajunction.com/products/wooden-train?ref=ad');
  });

  it('leaves www alone', async () => {
    const res = await visit('https://www.khilonajunction.com/products/wooden-train');
    expect(res.status).not.toBe(308);
    expect(res.headers.get('location')).toBeNull();
  });

  it('leaves the workers.dev test address alone', async () => {
    const res = await visit('https://khilona-web.example.workers.dev/');
    expect(res.headers.get('location')).toBeNull();
  });
});
