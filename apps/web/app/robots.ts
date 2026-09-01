import type { MetadataRoute } from 'next';

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';

/**
 * Crawl policy.
 *
 * Everything a visitor can reach is crawlable. The only entries left in
 * `disallow` are paths that are not pages at all — the JSON API and Next's
 * build output — plus the two flows that only ever exist mid-transaction and
 * carry order/session identifiers in the URL.
 *
 * Notably absent: /account, /login, /register, /cart, /wishlist, /compare and
 * the password flows. Blocking those, together with the `noindex` directives
 * this app used to emit from lib/seo-engine.ts, is what kept the storefront
 * out of results. Nothing here emits a robots meta tag any more — see
 * buildMetadata() in lib/seo-engine.ts, which now returns a fixed
 * `index,follow` for every page.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: [
          // Not HTML — the JSON API and the framework's own asset output.
          '/api/',
          '/_next/',
          // Transactional URLs carrying an order/session identifier. There is
          // nothing here to rank and the pages are meaningless without the
          // matching session.
          '/checkout/callback',
          '/checkout/success',
          '/checkout/failure',
        ],
      },
      {
        userAgent: 'Googlebot-Image',
        allow: '/',
        disallow: ['/api/'],
      },
    ],
    sitemap: `${SITE}/sitemap.xml`,
    host: SITE,
  };
}
