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
  // Node fetch decompresses gzip; never forward these or the browser double-decodes.
  'content-encoding',
  'content-length',
  'accept-encoding',
]);

function upstreamBase(): string {
  return getConfiguredApiUpstream();
}

function classifyProxyError(err: unknown): { code: string; message: string; status: number } {
  const raw = err instanceof Error ? err.message : String(err);
  const name = err instanceof Error ? err.name : '';
  const lower = raw.toLowerCase();

  if (name === 'TimeoutError' || lower.includes('aborted') || lower.includes('timeout')) {
    return {
      code: 'BACKEND_TIMEOUT',
      message: `Backend timeout contacting ${upstreamBase()} (${raw})`,
      status: 504,
    };
  }
  if (lower.includes('enotfound') || lower.includes('getaddrinfo') || lower.includes('dns')) {
    return {
      code: 'DNS_FAILURE',
      message: `DNS failure resolving backend ${upstreamBase()} (${raw})`,
      status: 502,
    };
  }
  if (lower.includes('econnrefused') || lower.includes('connection refused')) {
    return {
      code: 'CONNECTION_REFUSED',
      message: `Connection refused by backend ${upstreamBase()} (${raw})`,
      status: 502,
    };
  }
  if (lower.includes('econnreset') || lower.includes('socket hang up')) {
    return {
      code: 'CONNECTION_RESET',
      message: `Connection reset by backend ${upstreamBase()} (${raw})`,
      status: 502,
    };
  }
  if (lower.includes('certificate') || lower.includes('ssl') || lower.includes('tls')) {
    return {
      code: 'TLS_ERROR',
      message: `TLS/SSL error contacting backend ${upstreamBase()} (${raw})`,
      status: 502,
    };
  }
  return {
    code: 'NETWORK_ERROR',
    message: `Network error contacting backend ${upstreamBase()} (${raw})`,
    status: 502,
  };
}

function buildOutgoingHeaders(req: NextRequest): Headers {
  const headers = new Headers();
  req.headers.forEach((value, key) => {
    if (!HOP_BY_HOP.has(key.toLowerCase())) headers.set(key, value);
  });
  // Force identity so Nest compression middleware skips gzip; Vercel→browser stays plain JSON.
  headers.set('accept-encoding', 'identity');
  return headers;
}

function buildResponseHeaders(res: Response): Headers {
  const outHeaders = new Headers();
  res.headers.forEach((value, key) => {
    const lower = key.toLowerCase();
    if (HOP_BY_HOP.has(lower)) return;
    if (lower === 'set-cookie') return;
    outHeaders.set(key, value);
  });

  // Preserve multiple Set-Cookie headers (refresh + CSRF). Headers.set() would coalesce them.
  const getSetCookie = (res.headers as Headers & { getSetCookie?: () => string[] }).getSetCookie;
  const cookies = typeof getSetCookie === 'function' ? getSetCookie.call(res.headers) : [];
  for (const cookie of cookies) {
    outHeaders.append('set-cookie', cookie);
  }
  if (cookies.length === 0) {
    const single = res.headers.get('set-cookie');
    if (single) outHeaders.append('set-cookie', single);
  }

  return outHeaders;
}

async function proxyFetch(
  target: string,
  init: RequestInit & { duplex?: 'half' },
  method: string,
): Promise<Response> {
  const started = Date.now();
  try {
    const res = await fetch(target, init);
    console.warn(
      JSON.stringify({
        msg: 'admin-proxy',
        method,
        target,
        status: res.status,
        ms: Date.now() - started,
      }),
    );
    return res;
  } catch (err) {
    console.error(
      JSON.stringify({
        msg: 'admin-proxy-error',
        method,
        target,
        ms: Date.now() - started,
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    throw err;
  }
}

async function proxy(req: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const base = upstreamBase();
  const isProd = process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';

  if (isProd && /localhost|127\.0\.0\.1/.test(base)) {
    return NextResponse.json(
      {
        success: false,
        data: null,
        error: {
          code: 'API_URL_MISCONFIGURED',
          message:
            'Admin API proxy is pointed at localhost in production. Set API_URL to https://toy-junction-production.up.railway.app/v1 in Vercel and redeploy.',
        },
      },
      { status: 503 },
    );
  }

  const { path } = await context.params;
  const incomingPath = `/api/backend/${path.join('/')}${req.nextUrl.search}`;
  const target = `${base}/${path.join('/')}${req.nextUrl.search}`;

  const headers = buildOutgoingHeaders(req);
  const method = req.method.toUpperCase();
  const init: RequestInit & { duplex?: 'half' } = {
    method,
    headers,
    redirect: 'manual',
    signal: AbortSignal.timeout(115_000),
    cache: 'no-store',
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
    res = await proxyFetch(target, init, method);
    // Retry once for transient upstream failures on safe methods only.
    if (
      (method === 'GET' || method === 'HEAD') &&
      (res.status === 502 || res.status === 503 || res.status === 504)
    ) {
      await new Promise((r) => setTimeout(r, 500));
      res = await proxyFetch(target, init, method);
    }
  } catch (err) {
    // One retry for GET network failures.
    if (method === 'GET' || method === 'HEAD') {
      try {
        await new Promise((r) => setTimeout(r, 500));
        res = await proxyFetch(target, init, method);
      } catch (retryErr) {
        const classified = classifyProxyError(retryErr);
        return NextResponse.json(
          {
            success: false,
            data: null,
            error: {
              code: classified.code,
              message: classified.message,
              incomingPath,
              outgoingUrl: target,
            },
          },
          { status: classified.status },
        );
      }
    } else {
      const classified = classifyProxyError(err);
      return NextResponse.json(
        {
          success: false,
          data: null,
          error: {
            code: classified.code,
            message: classified.message,
            incomingPath,
            outgoingUrl: target,
          },
        },
        { status: classified.status },
      );
    }
  }

  // Buffer body so we own uncompressed bytes and Content-Length stays consistent.
  let bodyBytes: Uint8Array;
  const bufferStarted = Date.now();
  try {
    bodyBytes = new Uint8Array(await res.arrayBuffer());
  } catch (err) {
    const classified = classifyProxyError(err);
    console.error(
      JSON.stringify({
        msg: 'admin-proxy-body-error',
        method,
        target,
        upstreamStatus: res.status,
        error: err instanceof Error ? err.message : String(err),
      }),
    );
    return NextResponse.json(
      {
        success: false,
        data: null,
        error: {
          code: classified.code,
          message: `Upstream response body failed after HTTP ${res.status}: ${classified.message}`,
          incomingPath,
          outgoingUrl: target,
        },
      },
      { status: classified.status },
    );
  }
  const outHeaders = buildResponseHeaders(res);
  outHeaders.set('content-length', String(bodyBytes.byteLength));
  outHeaders.set('x-admin-proxy-upstream', base);
  outHeaders.set('x-admin-proxy-body-ms', String(Date.now() - bufferStarted));

  return new NextResponse(new Blob([bodyBytes]), { status: res.status, headers: outHeaders });
}

export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
export const OPTIONS = proxy;
