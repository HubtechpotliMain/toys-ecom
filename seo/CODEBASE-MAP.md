# Codebase map (SEO view)

Branch `seo/full-overhaul`, cut from the deployed `main` `3c2f3628` on 26 Nov 2026.

## Stack (corrected against the brief)

| Brief said | Actual |
|---|---|
| Next.js 15 storefront | Next.js **15.5**, **App Router**, React Compiler on. Deployed on **Cloudflare Workers** (OpenNext), not Vercel |
| NestJS API | NestJS API + BullMQ worker on **Railway** (`https://api.khilonajunction.com/v1`) |
| PostgreSQL + Prisma | PostgreSQL + **Drizzle** (`database/`). No Prisma anywhere |
| 700+ products | 768 published products (live list API, 26 Nov) |

Monorepo: `apps/web` (storefront), `apps/admin`, `apps/api`, `apps/mobile`, `packages/*` (`@repo/types`, `@repo/ui`…), `database/`.

## Routes (apps/web/app)

Build output, 26 Nov (○ static, ● ISR/SSG, ƒ on demand).

| Page | Route | Mode |
|---|---|---|
| Home | `(shop)/page.tsx` | ○ ISR 1 min |
| Category | `(shop)/categories/[slug]` | ● ISR. Requests with `sort`/filter/`page` are rewritten by `middleware.ts` to `(shop)/category-filtered/[slug]` (ƒ); the public URL does not change |
| Subcategory | `(shop)/categories/[slug]/[sub]` | ● ISR (filtered: `category-filtered/[slug]/[sub]`) |
| Product | `(shop)/products/[slug]` | ● ISR |
| All toys | `(shop)/(listing)/products` | ƒ |
| Brand | `(shop)/brands/[slug]` | ● |
| Shop-by landing pages | `(shop)/explore/[type]/[slug]` (age, interest, occasion, budget, trending) | ● |
| Collections | `(shop)/collections/[slug]` | ƒ |
| Blog | `(content)/blog`, `(content)/blog/[slug]` | ○ / ● |
| CMS pages / policies | `(content)/pages/[slug]`, `(content)/policies/[slug]` | ● |
| Static content | `(content)/about`, `contact`, `faq`, `returns`, `shipping-policy`, `privacy`, `terms`… | ○ |
| Search | `(shop)/search` (under `(listing)`) | ƒ, always `noindex, follow` |
| 404 | `app/not-found.tsx` | ○ |
| robots | `app/robots.ts` | ○ |
| Sitemaps | `app/sitemap.xml` (index) + `app/sitemaps/[name]` (pages, categories, brands, collections, explore, blog, products-N) | ○ 1 h / ● |
| Merchant feed | `app/feed/google-merchant.xml` | ○ ISR 5 min |
| llms.txt | `app/llms.txt` (new) | ○ 1 day |

## Data fetching

All SEO-critical content is fetched on the server (`lib/api.ts` → public API) and is in the initial HTML. Verified with `curl` (no JS) on 26 Nov: `/products/360-stunt-remote-control-car` has the H1, 9 ₹ prices, 14 images, 8 product links, 10 category links, breadcrumbs and JSON-LD (OnlineStore+WebSite, ProductGroup, FAQPage, BreadcrumbList). `/categories/remote-control-rc` has the H1, 40 product links, breadcrumbs, CollectionPage + BreadcrumbList. The client-only parts are cart, wishlist, the view beacon and the "load more" grid, which also has crawlable page links.

## SEO modules

| Concern | File |
|---|---|
| Titles, descriptions, canonical, robots, OG/Twitter for every template | `apps/web/lib/seo-engine.ts` (`buildMetadata`, `productMeta`, `categoryMeta`, `exploreMeta`…) |
| JSON-LD builders (all types) | `apps/web/lib/json-ld.ts`; rendered by `components/seo/JsonLd.tsx` (escapes `<`) |
| ProductGroup / variants | `apps/web/lib/seo/product-group.ts` |
| Sitemaps | `apps/web/lib/seo/sitemap.ts` |
| Merchant feed | `apps/web/lib/seo/merchant-feed.ts` + `app/feed/google-merchant.xml/route.ts` |
| Legacy slugs → 301 | `apps/web/lib/seo/legacy-redirect.ts`, API `slug_history` + `redirects` |
| Real 404 for unknown slugs | `apps/web/lib/seo/route-gates.ts`, `htmlLimitedBots` in `next.config.ts` |
| Apex → www, lowercase paths, legacy `?subcategory=` | `apps/web/middleware.ts` |
| Category buying-guide links | `apps/web/lib/seo/category-guides.ts` |
| Category buying guides + FAQs (new) | `apps/web/lib/seo/category-content.ts`, rendered in `components/category/CategorySeoFooter.tsx` |
| Breadcrumb UI | `components/category/CategoryPageView.tsx`, PDP layout |
| Live validator | `apps/web/scripts/seo-validate.mjs` |
| Admin SEO screens (dashboard, product quality, FAQs, alt text, keywords) | `apps/admin/app/(dashboard)/seo/*`; API `apps/api/src/modules/seo/*` |

## Images, fonts, scripts

- `next/image` everywhere; `images.unoptimized` is on in production (Cloudflare Images quota, 24 Nov), so pages use pre-built 320/640 renditions from the media host through `srcset`.
- `next/font` for the display and body faces.
- GTM loads only after consent (`lib/analytics/consent-bootstrap.ts`); Meta pixel neutralised until consent.
- Static assets: `Cache-Control: public, max-age=31536000, immutable` (`next.config.ts` `headers()`).
