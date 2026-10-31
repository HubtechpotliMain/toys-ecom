# Architecture map (baseline, 2026-10-30)

Verified against the repository at `7e8995fe` (= `origin/main` = `toys-ecom/main`) and the live services. The repository and production agree on the API: the API runs `4decf3b3`. The commit after it, `7e8995fe`, is web-only, and its effect (skip link removed, no first-visit cookie prompt) is visible live.

## Applications and packages

| Unit | Stack (declared versions) | Hosting | Notes |
|---|---|---|---|
| `apps/web` storefront | Next `^15.5.23`, React `^19`, Tailwind 3.4, TS 5.7 | Vercel (`dpl_…` ids in HTML) | App Router; ISR on PDP/explore/blog (`revalidate = 60`, empty `generateStaticParams`); `htmlLimitedBots` regex in `next.config.ts` |
| `apps/api` | NestJS `^10.4.15`, Drizzle `^0.45.2`, BullMQ 5, ioredis 5, Meilisearch client 0.45, PDFKit 0.19, AWS S3 SDK (R2) | Railway, Nixpacks, `railway.json`; health `/v1/health/live`; start = migrate then serve | Global per-IP throttler 300/min (`THROTTLE_LIMIT`), Redis storage; `trust proxy` = 1 |
| `apps/admin` | Next `^15.5.23` | Vercel | Calls API directly (`/admin/*`) |
| `apps/mobile` | Expo `~57.0.20`, RN 0.86.3 | EAS | out of scope this pass |
| `database/` | drizzle-orm 0.45, drizzle-kit 0.31, postgres.js 3.4 | Postgres (Railway) | journal `when` ordering has historical regressions (0031–0057, 0080–0088); `run-migrate.cjs` self-heals critical columns |
| `packages/types` | TS | built to `dist` | `business-identity.ts` = single seller identity source |
| `packages/utils`, `packages/ui`, `packages/config` (Tailwind tokens), `packages/db` | | | |

## Runtime services (live `/v1/health`)

Database healthy · Redis healthy (no memory fallback) · Meilisearch healthy, `searchEnabled: true` · R2 storage healthy · BullMQ producer 1 / worker 1 (the API consumes jobs) · email provider configured (Resend).

## Public routes (`apps/web/app`, route groups stripped)

Shop: `/`, `/products`, `/products/[slug]`, `/categories`, `/categories/[slug]`, `/categories/[slug]/[sub]`, `/brands`, `/brands/[slug]`, `/collections`, `/collections/[slug]`, `/explore`, `/explore/[type]/[slug]` (age, interest, occasion, budget, trending), `/explore/gift-finder`, `/explore/assistant`, `/explore/smart-collections[/slug]`, `/search`, `/compare`, `/wishlist`.
Content: `/about`, `/contact`, `/faq`, `/blog`, `/blog/[slug]`, `/policies/[slug]`, `/pages/[slug]`, `/press`, `/investor`, `/support`, `/careers`, `/affiliate`, `/become-seller`, `/gift-cards`, `/store-locator`, `/track-order`, `/compliance`, `/security`, `/cookies`, legacy `/privacy` `/terms` `/refund` `/returns` `/cancellation` `/shipping-policy`.
Account and checkout (disallowed in robots.txt): `/account/**`, `/cart`, `/checkout/**`, `/login`, `/register`, `/forgot-password`, `/reset-password`, `/verify-email`, `/auth/magic`, `/preview/[token]`.
Machine endpoints: `/sitemap.xml`, `/sitemaps/[name]` (pages, categories, brands, collections, explore, blog, products-N), `/feed/google-merchant.xml`, `/api/revalidate`, `/api/proxy/[...path]`.

## SEO plumbing

| Concern | Location |
|---|---|
| Metadata builders, thin-page `noindex` gate | `apps/web/lib/seo-engine.ts` (`productMeta`, `exploreMeta`, `brandMeta`, `fallbackMeta`, `MIN_INDEXABLE_PRODUCTS`) |
| Sitemaps | `apps/web/lib/seo/sitemap.ts` (`API_MAX_PAGE_SIZE = 100`, throws at runtime on fetch failure) |
| Merchant feed | `apps/web/app/feed/google-merchant.xml/route.ts` (pages at 100, throws instead of serving a partial catalogue) |
| JSON-LD | `apps/web/lib/json-ld.ts` (OnlineStore + WebSite on every page; Product, BreadcrumbList, FAQPage, CollectionPage, BlogPosting per template) |
| Existence gates (real 404s before streaming) | `apps/web/lib/seo/route-gates.ts` + `layout.tsx` beside each detail route's `loading.tsx` |
| Slug history redirects | `apps/web/lib/seo/legacy-redirect.ts` |
| Business identity on storefront | `apps/web/lib/company.ts`, `packages/types/src/site-chrome.ts` (`normalizeSiteChromeContact`) |

## Images

Originals in Cloudflare R2 (`pub-…r2.dev/uploads/…`), with pre-generated variants (`/variants/<asset>/{thumbnail,small,medium,…}`) and Next image optimisation (`/_next/image?…&w=…&q=75`). The homepage hero is preloaded with a full `srcset`. One homepage category tile hot-links `m.media-amazon.com`. That's a content issue, see the UX audit.

## Analytics and consent

`apps/web/lib/analytics/consent-bootstrap.ts` (inline in `app/layout.tsx`) sets Consent Mode v2 defaults to denied and loads GTM `GTM-TBS6L6VM` / Meta Pixel `1369075972066142` only after consent. `lib/analytics/events.ts` is the single e-commerce event module: slug item ids, INR, order number as transaction id, purchase deduplicated. Consent UI: `components/security/CookieConsentBanner.tsx`, opened from the footer's "Cookie settings" link (no first-visit prompt since `7e8995fe`).

## Invoices

Single renderer `apps/api/src/modules/invoices/invoice-pdf.ts`; service `invoice.service.ts`; storage R2 `invoices/INV-<order>.pdf`; credit notes `apps/api/src/modules/returns/refund-engine.service.ts` (R2 `credit-notes/`). See `invoice-identity-root-cause.md`.

## Caching layers

1. Vercel full-route cache / ISR (`x-vercel-cache` HIT, STALE, MISS). PDP and explore revalidate after 60 s.
2. Next data cache (`fetch` with `next.revalidate`, tags `product:<slug>`, `homepage`, `taxonomy`). On-demand revalidation via `/api/revalidate`.
3. API HTTP caching: `Cache-Control: public, max-age=30, s-maxage=120` on catalogue reads.
4. Redis in the API (for example `settings:public`, with the identity keys overlaid from code on every read).

## Deployment and migration paths

- Push `main` to `origin` (hubtechpotli/Toy-Junction) and `toys-ecom`. Vercel deploys web and admin. Railway's GitHub integration deploys the API: Nixpacks build, then `run-migrate.cjs`, then `main.js`.
- `.github/workflows/deploy-api.yml` skips its own deploy when `RAILWAY_TOKEN` is absent.
- A second Railway service (`railway.worker.json`, `QUEUE_ROLE=worker`) is documented in `docs/deployment/worker-service.md`. Whether it exists in production is **unverified** (Railway CLI not logged in here).

## Tooling available this session

Available: Bash/Node, the repo's own vitest and tsc, local Chrome with Playwright, the built-in browser pane, web search (US-located, not India-geolocated), public API and site fetches.
Not available: Google Search Console, GA4, Merchant Center, Ahrefs/Similarweb (need auth), PageSpeed Insights (anonymous daily quota exhausted), the local Lighthouse install (missing `legacy-javascript` dependency), Railway CLI (not logged in), production database (credentials file is deny-listed, correctly).
