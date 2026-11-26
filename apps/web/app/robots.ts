import type { MetadataRoute } from 'next';
import { getSiteUrl } from '@/lib/format';

const SITE = getSiteUrl();

/**
 * Crawl policy.
 *
 * Product, category, subcategory, brand, collection, explore, blog and
 * content pages are all crawlable. What is disallowed falls into three
 * buckets, none of which can ever rank:
 *
 *  1. Not HTML — the JSON API proxy and Next's build output.
 *  2. Per-visitor pages — cart, checkout, account, auth, wishlist, compare,
 *     personalised collections, CMS previews. They also carry a `noindex`
 *     meta tag (see the route-group layouts and lib/seo-engine.ts), but a
 *     robots block stops Googlebot spending crawl budget fetching them at
 *     all.
 *  3. Unbounded URL spaces — internal search (`/search?q=…`) and the
 *     sort/price/stock refinements on listing pages. Every one of those views
 *     already canonicalises to its base listing, so nothing is lost by not
 *     crawling them; what is gained is that a 145-product catalogue does not
 *     present Googlebot with tens of thousands of filter permutations.
 *
 * Deliberately still crawlable: `?page=`, `?brand=` and `?age=` on category
 * pages. Pagination carries products that appear nowhere else, and the brand/
 * age refinements are the crawl path to products for shoppers who arrive via
 * a brand — their canonical points at the base category and (since Nov 2026)
 * they are served `noindex,follow`, which Google can only see because these
 * URLs are NOT disallowed here.
 *
 * Known trade-off (seo/DECISIONS.md D-4): `/search` and `?sort=` views carry
 * `noindex` but are also disallowed, so Google never reads that noindex. That
 * is deliberate — Google's faceted-navigation guidance prefers robots.txt for
 * unbounded parameter spaces, and none of these URLs is linked as a landing
 * page. Remove a line here only if Search Console shows such URLs "Indexed,
 * though blocked by robots.txt".
 */
const DISALLOW = [
  // 1. Not HTML. `/_next/` is deliberately NOT blocked: Googlebot must
  // fetch /_next/static JS and CSS to render pages, and a blanket block
  // (present until Sept 2026) degrades rendering-dependent indexing.
  '/api/',
  '/_next/data/',
  // 2. Per-visitor
  '/cart',
  '/checkout',
  '/account',
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/auth/',
  '/preview/',
  '/wishlist',
  '/compare',
  '/explore/smart-collections',
  '/explore/assistant',
  // 3. Unbounded
  '/search',
  '/*?*sort=',
  '/*?*minPrice=',
  '/*?*maxPrice=',
  '/*?*discount=',
  '/*?*inStock=',
  '/*?*view=',
];

/**
 * Search and AI crawlers named explicitly (Nov 2026 SEO brief), so the policy
 * is visible in robots.txt rather than implied by `*`. Decision recorded in
 * seo/DECISIONS.md: all are ALLOWED — AI answer engines (ChatGPT search,
 * Perplexity, Claude, Gemini, Apple) are a discovery channel for a small shop.
 * To opt out of AI training only, move GPTBot, Google-Extended,
 * Applebot-Extended and ClaudeBot into a `disallow: '/'` group.
 *
 * A crawler obeys ONLY the most specific group that names it, never `*` as
 * well, so every named group carries the same disallow list.
 */
export const NAMED_CRAWLERS = [
  'Googlebot',
  'Bingbot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'GPTBot',
  'PerplexityBot',
  'ClaudeBot',
  'Claude-SearchBot',
  'Claude-User',
  'Google-Extended',
  'Applebot',
  'Applebot-Extended',
] as const;

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: '*',
        allow: '/',
        disallow: DISALLOW,
      },
      {
        userAgent: [...NAMED_CRAWLERS],
        allow: '/',
        disallow: DISALLOW,
      },
      {
        // Product imagery is a discovery channel in its own right for toys.
        userAgent: 'Googlebot-Image',
        allow: '/',
        disallow: ['/api/'],
      },
    ],
    sitemap: `${SITE}/sitemap.xml`,
    host: SITE,
  };
}
