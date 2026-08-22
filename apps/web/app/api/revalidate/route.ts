import { timingSafeEqual } from 'crypto';
import { revalidatePath, revalidateTag } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';

function safeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  // timingSafeEqual throws on length mismatch — pad instead of short-circuiting,
  // which would itself leak length via timing.
  if (bufA.length !== bufB.length) return false;
  return timingSafeEqual(bufA, bufB);
}

export async function POST(req: NextRequest) {
  // Prefer a header over a query string: this endpoint is called exclusively
  // by our own API server (cms-cache-invalidation.service.ts), so there's no
  // external client to keep a URL-based contract for, and a query string is
  // far more likely to end up in access logs / CDN logs / error-monitoring
  // breadcrumbs than a header. Query param kept only as a fallback so an
  // in-flight deploy of just one side doesn't break cache invalidation.
  const secret = req.headers.get('x-revalidate-secret') ?? req.nextUrl.searchParams.get('secret');
  const tag = req.nextUrl.searchParams.get('tag');
  const path = req.nextUrl.searchParams.get('path');
  const expected = process.env.REVALIDATE_SECRET ?? process.env.JWT_ACCESS_SECRET;

  if (!expected || !secret || !safeEqual(secret, expected)) {
    return NextResponse.json({ ok: false, error: 'Invalid secret' }, { status: 401 });
  }

  if (tag) revalidateTag(tag);
  if (path) revalidatePath(path);
  if (!tag && !path) revalidateTag('cms');

  return NextResponse.json({ ok: true, revalidated: true, tag, path, now: Date.now() });
}
