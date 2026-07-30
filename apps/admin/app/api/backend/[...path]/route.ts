import { NextRequest, NextResponse } from 'next/server';
import { getConfiguredApiUpstream } from '@/lib/api-base';

/** Vercel Pro: allow long AI/SEO requests through the admin proxy (rewrites timeout ~10–60s). */
export const maxDuration = 120;
export const runtime = 'nodejs';

const HOP_BY_HOP = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailers',
  'transfer-encoding',
  'upgrade',
  'host',
]);

function upstreamBase(): string {
  return getConfiguredApiUpstream();
}

async function proxy(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const base = upstreamBase();
  const isProd =
    process.env.VERCEL === '1' ||
    process.env.NODE_ENV === 'production';

  if (isProd && /localhost|127\.0\.0\.1/.test(base)) {
    return NextResponse.json(
      {
        success: false,
        data: null,
        error: {
          code: 'API_URL_MISCONFIGURED',
          message:
            'Admin API proxy is pointed at localhost in production. Set API_URL (or NEXT_PUBLIC_API_URL) to https://toy-junction-production.up.railway.app/v1 in Vercel and redeploy.',
        },
      },
      { status: 503 },
    );
  }

  const { path } = await context.params;
  const target = `${base}/${path.join('/')}${req.nextUrl.search}`;

  const headers = new Headers();
  req.headers.forEach((value, key) => {
    if (!HOP_BY_HOP.has(key.toLowerCase())) headers.set(key, value);
  });

  const method = req.method.toUpperCase();
  const init: RequestInit & { duplex?: 'half' } = {
    method,
    headers,
    redirect: 'manual',
    signal: AbortSignal.timeout(115_000),
  };

  if (method !== 'GET' && method !== 'HEAD') {
    const body = await req.arrayBuffer();
    if (body.byteLength > 0) {
      init.body = body;
      init.duplex = 'half';
    }
  }

  let res: Response;
  try {
    res = await fetch(target, init);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Proxy fetch failed';
    return NextResponse.json(
      {
        success: false,
        data: null,
        error: {
          code: 'PROXY_ERROR',
          message: `Cannot reach API at ${base} (${message}). Check Railway API health and Vercel API_URL.`,
        },
      },
      { status: 502 },
    );
  }

  const outHeaders = new Headers();
  res.headers.forEach((value, key) => {
    if (!HOP_BY_HOP.has(key.toLowerCase())) outHeaders.set(key, value);
  });

  return new NextResponse(res.body, { status: res.status, headers: outHeaders });
}

export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
export const OPTIONS = proxy;
