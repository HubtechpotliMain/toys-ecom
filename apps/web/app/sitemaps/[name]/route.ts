import { NextResponse } from 'next/server';
import { buildSegment, renderUrlset } from '@/lib/seo/sitemap';

export const revalidate = 3600;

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
