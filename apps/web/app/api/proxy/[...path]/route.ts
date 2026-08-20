import { NextRequest, NextResponse } from 'next/server';
import { getAccessToken, getGuestId } from '@/lib/auth-server';
import { getApiUrl } from '@/lib/api-client';

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/v1';

async function handleProxy(req: NextRequest) {
  try {
    const path = req.nextUrl.pathname.replace('/api/proxy', '');
    const search = req.nextUrl.search;
    const url = `${API_BASE_URL}${path}${search}`;

    const headers = new Headers(req.headers);
    headers.delete('host');
    headers.delete('cookie');
    headers.delete('connection');

    const accessToken = await getAccessToken();
    if (accessToken) {
      headers.set('Authorization', `Bearer ${accessToken}`);
    }

    const guestId = await getGuestId();
    if (guestId && !headers.has('X-Guest-Id')) {
      headers.set('X-Guest-Id', guestId);
    }

    const options: RequestInit = {
      method: req.method,
      headers,
      redirect: 'manual',
    };

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      const body = await req.arrayBuffer();
      if (body.byteLength > 0) {
        options.body = body;
      }
    }

    const response = await fetch(url, options);

    const resHeaders = new Headers(response.headers);
    resHeaders.delete('content-encoding');
    resHeaders.delete('transfer-encoding');

    return new NextResponse(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers: resHeaders,
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { success: false, error: { message: err instanceof Error ? err.message : 'Proxy Error' } },
      { status: 500 }
    );
  }
}

export const GET = handleProxy;
export const POST = handleProxy;
export const PUT = handleProxy;
export const PATCH = handleProxy;
export const DELETE = handleProxy;
