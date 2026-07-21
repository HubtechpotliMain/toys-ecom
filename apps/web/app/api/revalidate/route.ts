import { revalidatePath, revalidateTag } from 'next/cache';
import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  const secret = req.nextUrl.searchParams.get('secret');
  const tag = req.nextUrl.searchParams.get('tag');
  const path = req.nextUrl.searchParams.get('path');
  const expected = process.env.REVALIDATE_SECRET ?? process.env.JWT_ACCESS_SECRET;

  if (!expected || secret !== expected) {
    return NextResponse.json({ ok: false, error: 'Invalid secret' }, { status: 401 });
  }

  if (tag) revalidateTag(tag);
  if (path) revalidatePath(path);
  if (!tag && !path) revalidateTag('cms');

  return NextResponse.json({ ok: true, revalidated: true, tag, path, now: Date.now() });
}
