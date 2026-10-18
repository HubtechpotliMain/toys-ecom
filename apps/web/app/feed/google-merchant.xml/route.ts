/**
 * Google Merchant Center product feed (Shopping RSS 2.0 / g: namespace).
 *
 * Sourced entirely from real catalog data — no invented identifiers, descriptions,
 * or category taxonomy. Known gaps (see docs/seo/strategy.md follow-up notes):
 *   - `barcode` is a free-form field in the catalog, not guaranteed to be a real
 *     GTIN — only emitted as g:gtin when it matches a valid GTIN-8/12/13/14 length,
 *     otherwise omitted rather than guessed.
 *   - g:google_product_category is populated from a backend-maintained slug map
 *     (apps/api google-product-taxonomy.ts) — only for categories present in that
 *     map; unmapped categories omit the field rather than guessing.
 *   - Descriptions are name/brand-derived since SearchView has no long-form
 *     description field; wire in metaDescription once the list API exposes it.
 *   - No brand/category identifier fields (missing gtin AND mpn together is a
 *     Merchant Center warning, not a blocker, but flag products lacking both
 *     for data entry follow-up).
 */
import { NextResponse } from 'next/server';
import { catalogApi } from '@/lib/api';
import { absoluteUrl } from '@/lib/format';
import { API_MAX_PAGE_SIZE } from '@/lib/seo/sitemap';
import type { SearchView } from '@repo/types';

export const revalidate = 3600;

const GTIN_PATTERN = /^\d{8}$|^\d{12,14}$/;

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function resolveImage(url: string | null): string | null {
  if (!url) return null;
  return url.startsWith('http') ? url : absoluteUrl(url);
}

function buildItem(p: SearchView, taxonomy: Record<string, string>): string | null {
  const price = p.pricing?.sellingPrice;
  if (!p.slug || price == null) return null;

  const link = absoluteUrl(`/products/${p.slug}`);
  const image = resolveImage(p.thumbnailUrl);
  const description = `${p.name}${p.brand?.name ? ` by ${p.brand.name}` : ''} — available at Khilona Junction.`;
  const gtin = p.barcode && GTIN_PATTERN.test(p.barcode) ? p.barcode : null;
  const googleCategory = taxonomy[p.category.slug];

  return `
    <item>
      <g:id>${escapeXml(p.slug)}</g:id>
      <title>${escapeXml(p.name)}</title>
      <description>${escapeXml(description)}</description>
      <link>${escapeXml(link)}</link>
      ${image ? `<g:image_link>${escapeXml(image)}</g:image_link>` : ''}
      <g:availability>${p.inStock ? 'in stock' : 'out of stock'}</g:availability>
      <g:price>${Number(price).toFixed(2)} INR</g:price>
      <g:condition>new</g:condition>
      ${p.brand?.name ? `<g:brand>${escapeXml(p.brand.name)}</g:brand>` : ''}
      ${gtin ? `<g:gtin>${escapeXml(gtin)}</g:gtin>` : ''}
      ${p.mpn ? `<g:mpn>${escapeXml(p.mpn)}</g:mpn>` : ''}
      ${!gtin && !p.mpn ? '<g:identifier_exists>no</g:identifier_exists>' : ''}
      ${googleCategory ? `<g:google_product_category>${escapeXml(googleCategory)}</g:google_product_category>` : ''}
      <g:product_type>${escapeXml(p.category.name)}</g:product_type>
      ${p.ageMin != null && p.ageMax != null ? `<g:custom_label_0>${escapeXml(`age ${p.ageMin}-${p.ageMax}`)}</g:custom_label_0>` : ''}
    </item>`;
}

export async function GET() {
  const items: string[] = [];
  const limit = API_MAX_PAGE_SIZE;
  // 5,000 products. Raise it (and expect a longer render) before the catalog gets there.
  const maxPages = 50;

  const taxonomy = await catalogApi
    .getGoogleProductTaxonomy()
    .then((res) => res.data ?? {})
    .catch(() => ({}) as Record<string, string>);

  // Merchant Center treats every successful fetch as the complete catalog, so
  // a partial or empty feed delists the missing products. Any failure throws
  // instead: at runtime ISR keeps serving the last good file, and during
  // `next build` the deploy fails and the previous one stays live — both are
  // better than publishing a truncated catalog.
  for (let page = 1; ; page += 1) {
    if (page > maxPages) {
      throw new Error(`Merchant feed exceeded ${maxPages} pages of ${limit}; raise maxPages`);
    }
    const res = await catalogApi.getProducts({ page, limit, sort: 'newest' } as never);
    const products = res.data ?? [];
    for (const p of products) {
      const item = buildItem(p, taxonomy);
      if (item) items.push(item);
    }
    if (products.length < limit) break;
  }

  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:g="http://base.google.com/ns/1.0">
  <channel>
    <title>Khilona Junction Product Feed</title>
    <link>${absoluteUrl('/')}</link>
    <description>Khilona Junction product catalog for Google Merchant Center</description>${items.join('')}
  </channel>
</rss>`;

  return new NextResponse(xml, {
    headers: {
      'Content-Type': 'application/xml; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=7200',
    },
  });
}
