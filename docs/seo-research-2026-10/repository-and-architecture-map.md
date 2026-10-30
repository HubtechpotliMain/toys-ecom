# Repository and architecture map

Monorepo (pnpm 9.15, turbo, Node >= 22): `apps/web` (Next.js ^15.5.23, React 19, vitest 2, App Router, ISR, hosted on Vercel), `apps/api` (NestJS-style API, Postgres via Drizzle, Redis, hosted on Railway), `apps/admin`, `apps/mobile` (Expo), packages `db`, `types`, `ui`, `utils`, `config`.

SEO implementation (web):
- Sitemaps: `app/sitemap.xml/route.ts` (index) and `app/sitemaps/[name]/route.ts`; builder `lib/seo/sitemap.ts` (segments pages, categories, brands, collections, explore, blog, products-N at 1,000/chunk; `revalidate = 3600`).
- Metadata engine: `lib/seo-engine`, `lib/json-ld`; legacy redirects `lib/seo/legacy-redirect`.
- Feed: `/feed/google-merchant.xml`.
- Banners: `components/banners/*` (BannerCard, slider, renderer).
- Listing routes under `app/(shop)/(listing)/` share `loading.tsx`, which causes soft 404s for collections (and previously brands).
- Existing docs: `docs/seo/BASELINE-AUDIT.md`, `docs/seo/strategy.md`, `docs/seo/faceted-navigation-policy.md`, `docs/seo-audit-2026-10/*`.

Git state at start: branch `main`, uncommitted owner changes (`.claude/launch.json`, staged rename of `brands/[slug]/page.tsx` out of `(listing)`, several stray untracked files with junk names in `apps/` and repo root, and two untracked audit files). None were touched except the banner files below.

Public route templates: `/`, `/products`, `/products/[slug]`, `/categories`, `/categories/[slug]`, `/brands/[slug]`, `/collections/[slug]`, `/explore/*`, `/blog/[slug]`, `/pages/[slug]`, `/policies/[slug]`. Live counts: pages 17, categories 61, brands 1, collections 4, explore 19, blog 15, products 462.

Tool access this run: HTTP fetch (curl/node), local vitest/tsc. Unavailable: Search Console, Merchant Center, GA4, PSI quota/key, backlink tools, Playwright MCP (failed to connect).
