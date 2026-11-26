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
import { plainText } from '@/lib/json-ld';
import { publishableBrandName } from '@/lib/brand';
import { feedPrices, merchantAgeGroup, merchantShipping } from '@/lib/seo/merchant-feed';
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

/** Collapses the irregular whitespace that catalog names carry ("Cards   – 55 PCS"). */
function tidy(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

const DETAIL_CONCURRENCY = 8;
const MAX_DESCRIPTION = 4900; // Merchant Center limit is 5,000 characters

const MAX_ADDITIONAL_IMAGES = 10; // Merchant Center accepts up to 10

interface FeedDetail {
  description?: string;
  /** Gallery images after the first, as the product page shows them. */
  additionalImages: string[];
}

/**
 * The list payload has no description and only one image, so both are read
 * from the detail endpoint. A failed lookup falls back to the name/brand
 * template for that one product; it never fails the feed.
 */
async function loadDetails(slugs: string[]): Promise<Map<string, FeedDetail>> {
  const out = new Map<string, FeedDetail>();
  let next = 0;
  async function worker() {
    while (next < slugs.length) {
      const slug = slugs[next++]!;
      try {
        const res = await catalogApi.getProduct(slug);
        const product = res.data?.product;
        const g = product?.general;
        const text = plainText(g?.description || g?.shortDescription, MAX_DESCRIPTION);
        const images = (product?.media ?? [])
          .filter((m) => m.role !== 'video' && m.url)
          .map((m) => resolveImage(m.url ?? null))
          .filter((u): u is string => Boolean(u));
        out.set(slug, {
          ...(text ? { description: text } : {}),
          additionalImages: [...new Set(images)].slice(1, 1 + MAX_ADDITIONAL_IMAGES),
        });
      } catch {
        /* keep the template fallback */
      }
    }
  }
  await Promise.all(Array.from({ length: DETAIL_CONCURRENCY }, worker));
  return out;
}

function buildItem(
  p: SearchView,
  taxonomy: Record<string, string>,
  details: Map<string, FeedDetail>,
): string | null {
  const prices = feedPrices(p.pricing);
  if (!p.slug || !prices) return null;

  const link = absoluteUrl(`/products/${p.slug}`);
  const image = resolveImage(p.thumbnailUrl);
  const title = tidy(p.name);
  const brand = publishableBrandName(p.brand?.name);
  const description =
    details.get(p.slug)?.description ??
    `${title}${brand ? ` by ${brand}` : ''} — available at Khilona Junction.`;
  const gtin = p.barcode && GTIN_PATTERN.test(p.barcode) ? p.barcode : null;
  const googleCategory = taxonomy[p.category.slug];
  const ageGroup = merchantAgeGroup(p.ageMin, p.name);
  const shipping = merchantShipping(p.pricing?.sellingPrice);
  const additionalImages = (details.get(p.slug)?.additionalImages ?? []).filter((u) => u !== image);

  return `
    <item>
      <g:id>${escapeXml(p.slug)}</g:id>
      <title>${escapeXml(title)}</title>
      <description>${escapeXml(description)}</description>
      <link>${escapeXml(link)}</link>
      ${image ? `<g:image_link>${escapeXml(image)}</g:image_link>` : ''}
      ${additionalImages.map((u) => `<g:additional_image_link>${escapeXml(u)}</g:additional_image_link>`).join('')}
      <g:availability>${p.inStock ? 'in stock' : 'out of stock'}</g:availability>
      <g:price>${prices.price}</g:price>
      ${prices.salePrice ? `<g:sale_price>${prices.salePrice}</g:sale_price>` : ''}
      <g:condition>new</g:condition>
      ${brand ? `<g:brand>${escapeXml(brand)}</g:brand>` : ''}
      ${gtin ? `<g:gtin>${escapeXml(gtin)}</g:gtin>` : ''}
      ${p.mpn ? `<g:mpn>${escapeXml(p.mpn)}</g:mpn>` : ''}
      ${!gtin && !p.mpn ? '<g:identifier_exists>no</g:identifier_exists>' : ''}
      ${googleCategory ? `<g:google_product_category>${escapeXml(googleCategory)}</g:google_product_category>` : ''}
      <g:product_type>${escapeXml(tidy(p.category.name))}</g:product_type>
      ${ageGroup ? `<g:age_group>${ageGroup}</g:age_group>` : ''}
      ${shipping ?? ''}
      ${p.ageMin != null && p.ageMax != null ? `<g:custom_label_0>${escapeXml(p.ageMax >= 900 ? `age ${p.ageMin}+ months` : `age ${p.ageMin}-${p.ageMax} months`)}</g:custom_label_0>` : ''}
    </item>`;
}

export async function GET() {
  const items: string[] = [];
  const collected: SearchView[] = [];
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
    collected.push(...products);
    if (products.length < limit) break;
  }

  const details = await loadDetails(collected.map((p) => p.slug).filter(Boolean));
  for (const p of collected) {
    const item = buildItem(p, taxonomy, details);
    if (item) items.push(item);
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
