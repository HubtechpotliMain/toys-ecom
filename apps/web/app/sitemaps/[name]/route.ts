import { NextResponse } from 'next/server';
import { buildSegment, renderUrlset } from '@/lib/seo/sitemap';

export const revalidate = 3600;

/**
 * Opts the route into ISR. A dynamic segment with no `generateStaticParams`
 * is rendered on every request, so `revalidate` above did nothing and each
 * crawler hit rebuilt the file from 1 to 66 API calls (categories.xml took
 * 15 s on 24 Nov 2026). Returning no params means nothing is built at deploy
 * time, when the API may be unreachable; each file is built on first request
 * and then served from cache for an hour. A failed build throws, so the last
 * good file keeps being served.
 */
export function generateStaticParams(): Array<{ name: string }> {
  return [];
}
export const dynamicParams = true;

// /sitemaps/<segment>.xml — one child sitemap per entity type (plus one per
// 1,000-product chunk). Anything that is not a known segment is a plain 404.
export async function GET(_req: Request, ctx: { params: Promise<{ name: string }> }) {
  const { name } = await ctx.params;
  const segment = name.replace(/\.xml$/i, '');
  const urls = await buildSegment(segment);
  if (!urls) return new NextResponse('Not found', { status: 404 });
  return new NextResponse(renderUrlset(urls), {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400',
    },
  });
}
