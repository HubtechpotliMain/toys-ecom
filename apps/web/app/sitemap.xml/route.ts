import { NextResponse } from 'next/server';
import { listSegments, renderIndex } from '@/lib/seo/sitemap';

// The sitemap INDEX. Child sitemaps live at /sitemaps/<segment>.xml — see
// lib/seo/sitemap.ts for the inclusion rules and the product chunking.
export const revalidate = 3600;

export async function GET() {
  const segments = await listSegments();
  return new NextResponse(renderIndex(segments), {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600, stale-while-revalidate=86400',
    },
  });
}
