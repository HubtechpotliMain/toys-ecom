import { NextResponse } from 'next/server';

const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/v1';

export async function POST(request: Request) {
  const cookieHeader = request.headers.get('cookie') ?? '';

  const response = await fetch(`${API_BASE}/auth/refresh`, {
    method: 'POST',
    headers: {
      cookie: cookieHeader,
      'Content-Type': 'application/json',
    },
    credentials: 'include',
  });

  const body = await response.text();
  const next = new NextResponse(body, {
    status: response.status,
    headers: { 'Content-Type': 'application/json' },
  });

  const setCookie = response.headers.getSetCookie?.() ?? [];
  for (const cookie of setCookie) {
    next.headers.append('Set-Cookie', cookie);
  }

  return next;
}
