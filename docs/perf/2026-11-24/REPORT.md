# Khilona Junction performance pass — 24 Nov 2026

Branch `claude/perf-transform-nov24` (worktree `.claude/worktrees/perf-transform-nov24`), cut from the
deployed commit `9bc3b6b8`. **Not committed, not deployed.** No production data, DNS, Cloudflare or
Railway setting was changed.

## 1. Infrastructure as found (from config and live headers, not assumed)

```
Shopper (India) ──HTTPS──► Cloudflare edge (zone khilonajunction.com, proxied)
                               │
                               ├─ www / apex ─► Worker "khilona-web"   (Next.js 15.5, App Router, @opennextjs/cloudflare 1.20)
                               │                 ├ ISR pages: R2 bucket khilona-web-cache + regional cache
                               │                 ├ revalidation: Durable Object queue + sharded DO tag cache
                               │                 ├ static assets: Workers static assets (immutable)
                               │                 └ /api/proxy/* ──► api.khilonajunction.com
                               ├─ admin ─────► Worker "khilona-admin"
                               └─ api (DNS only, not proxied) ─► Railway: NestJS API (Node 22), Singapore
                                                                   ├ Postgres (Railway, same region, pool 10, statement timeouts)
                                                                   ├ Upstash/Railway Redis (throttler, catalog cache L2)
                                                                   └ worker service (BullMQ queues), same image
Images ──► https://pub-464047ea….r2.dev  (R2 bucket toy-ecom-media, r2.dev development endpoint)
           next/image is OFF (images.unoptimized) since the Cloudflare Images allowance ran out (403 / 9422)
```

Live facts measured today: homepage served `x-nextjs-cache: HIT` from colo SIN; on a warm connection an ISR
HIT costs ~80 ms of server time over a static asset; API `/products?limit=24` ≈ 100–160 ms round trip from
India. **Server time is not the bottleneck. What the browser is asked to download and run is.**

## 2. Diagnosis (ranked by measured impact)

| # | Problem | Evidence (live, 24 Nov) | Root cause |
|---|---|---|---|
| 1 | Product cards load full-size originals | Desktop homepage **28.7 MB** of images, 164 requests; mobile search 4.9 MB for 12 tiles (2048–4320 px, ~400 KB each, shown at 185 px) | `coerceCardView` / `searchViewToCardView` dropped the `thumbnail` renditions the API sends, so `CardImage` fell back to the original for every rail, grid and search card |
| 2 | Category and age-group tiles are 2048 px RGBA PNGs | 11 category tiles = **19 MB**, 7 age tiles = **18 MB**; mobile homepage never fires `load` within 90 s | API sends only the original URL; the DAM's renditions are never looked up |
| 3 | Main thread blocked 7–14 s on mobile category pages | TBT 12.5 s (4× CPU); same with images blocked → JavaScript + paint | (a) every card called `useCart()` → ~12 React Query observers per card, whole-store subscription; (b) card shimmer animated `background-position` (main-thread repaint every frame) and never stopped after load |
| 4 | Product gallery loads originals, even for 80 px thumbnails | PDP 656 KB images on mobile | gallery used `next/image` with optimisation off → original URL |
| 5 | Request fan-out | PDP fires **7 API calls at the same moment** (5 recommendation strategies + reviews + questions); homepage 3 CX calls | one request per recommendation rail |
| 6 | Images from `r2.dev` | rate-limited dev endpoint, no edge cache, extra DNS+TLS | no custom domain on the media bucket |
| 7 | Cloudflare bot JS detection | `/challenge-platform/scripts/jsd/main.js` ≈ 0.7 s main thread per page at 4× CPU | zone Bot Fight Mode / JS detections |
| 8 | No ceiling on server-side API reads | a stalled API holds dynamic pages open | `apiFetch` had no timeout |
| 9 | Banner impression burst | homepage fired 28 impression POSTs at mount, up to 31 API requests in flight | one POST per mounted BannerCard, hidden slides included |

## 3. Recommended architecture — keep A (Workers + Railway) and fix the payload

Decision matrix (✔ good, ~ workable, ✘ blocker):

| | A. Workers (OpenNext) + Railway API — **current** | B. Next on Railway Node + CF proxy | C. = A | D. Cloudflare vinext | E. Static export / SPA |
|---|---|---|---|---|---|
| Next.js compat (App Router 15.5, RSC, streaming, middleware) | ✔ in production since 23 Nov | ✔ native | — | ~ re-implementation of the Next API surface; next/font, ISR, middleware semantics unproven for this app | ✘ no ISR / middleware / auth |
| ISR + tag invalidation | ✔ R2 + DO tag cache, `/api/revalidate` | ~ filesystem cache per instance; multi-instance needs a shared cache handler | — | ~ different cache model | ✘ |
| Latency for India | ✔ renders at the edge colo; ISR HITs ~80 ms server time | ~ single Singapore origin (+60–90 ms RTT, every HTML request) | — | ✔ edge | ✔ |
| Image delivery | ~ renditions served directly (this change); needs media custom domain | same | — | same | same |
| Cost | ✔ Workers Paid $5/mo (moved off Vercel ~$93/mo) | ~ Railway compute for SSR, scales with traffic | — | ✔ | ✔ |
| Operational complexity / rollback | ✔ Workers versions + dashboard rollback | ~ another service to scale and patch | — | ✘ new framework, migration risk | ✘ rewrite |

**Recommendation: stay on A.** Every large win measured today is application-level (bytes and main-thread work),
and A already gives edge rendering in India at the lowest cost. vinext is not a hosting switch — it would need a
compatibility branch and a staging soak before it could even be compared; nothing measured today points to it.

## 4. Changes in this branch

### Storefront (`apps/web`)
- **Card renditions restored**: `lib/product-view/adapters.ts` keeps `thumbnail` (validated by
  `coerceCardThumbnail`); the unused per-card `blurHash` (~250 B base64 each, serialised twice) is dropped.
- **Gallery renditions**: `lib/rendition-sources.ts` builds srcset ladders from stored renditions
  (small 320 / medium 640 / webp ≤1280; 150 px thumbnail for the rail; PNG uploads use the alpha-preserving webp);
  `components/performance/RenditionImage.tsx` renders them with a fallback chain ending at the original, so a
  missing rendition can never show a broken image. `CardImage` now delegates to it (one implementation).
- **PDP hero preload** from `<head>` with the same srcset/sizes the gallery uses (`gallery-sizes.ts`).
- **Category / age-group / poster tiles** use `StoredImage`, which prefers renditions when the API supplies them and
  is exactly the previous `next/image` otherwise.
- **Hero banner art direction** is one `<picture>`: each device downloads one crop (desktop used to fetch the eager
  mobile crop too), with a fallback to the originals if a rendition fails.
- **`useAddToCart()`** split out of `useCart()` (same mutation, shared code); product cards use it instead of the
  full cart hook.
- **Card shimmer** is compositor-only (`transform`) and stops once the image loads; respects reduced motion.
- **Recommendation batcher** (`lib/recommendation-batcher.ts`): rails mounted together share one
  `GET /cx/recommendations/batch`; only same product + same shopper are combined; falls back to single calls if the
  API lacks the endpoint (storefront and API deploy separately) or a strategy fails.
- **Banner impressions counted when seen** (`lib/banner-impressions.ts`): one shared IntersectionObserver (≥50%
  visible, once per page view), sent on idle, at most two in flight. Impression numbers in banner analytics will
  drop to banners actually seen — previously every mounted slide counted, hidden ones included.
- **10 s ceiling on server-side API reads** (`lib/api-client.ts`), as a race so Next's per-render de-duplication
  still applies; writes are never timed out.
- **`preconnect`** to the media origin in the root layout.
- **Media host switch** (`lib/media-url.ts`): when `NEXT_PUBLIC_MEDIA_ORIGIN` is set at build time, `r2.dev` URLs are
  rewritten at render; stored URLs never change; unset to revert.

### API (`apps/api`)
- `MediaVariantsLookupService` + `media-url-variants.ts`: for `/homepage`, `/homepage/categories`,
  `/homepage/banners`, `/homepage/choose-your-adventure` and `/content/age-groups`, attaches the DAM renditions of
  each upload URL as an additive sibling (`imageUrl` → `imageUrlVariants`, …). One join query per payload, memoised
  60 s, never mutates cached objects, never fails the request.
- `GET /cx/recommendations/batch?items=strategy:limit,…&productId=` — up to 8 strategies, limit 1–24, per-item
  failure isolation; same auth and guest handling as the single endpoint.

### Tooling
- `scripts/perf/measure.mjs` — real-Chrome lab measurement (mobile: 4× CPU, 1.6 Mbps, 150 ms RTT; desktop),
  medians of cold loads, LCP element, TBT, bytes by type, API call count and peak concurrency, broken images;
  `--assert` checks `scripts/perf/budgets.json` and exits 1 on a breach; `--settle` for pages whose `load`
  never fires.

## 5. Measurements

Baseline (live site, 3 cold loads each, this machine in India; `baseline-live.json`):

| Page | Profile | TTFB | LCP | TBT | Images | JS | Requests |
|---|---|---|---|---|---|---|---|
| `/` | desktop | 1.4 s | 19.7 s | 0.4 s | 28.7 MB | 511 KB | 164 |
| `/` | mobile | — | did not load in 90 s | — | — | — | — |
| `/categories/diecast` | mobile | 1.8 s | 4.7 s | 12.5 s | 7.0 MB | 507 KB | 97 |
| `/products/…` | mobile | 1.7 s | 6.9 s | 2.5 s | 0.66 MB | 397 KB | 72 |
| `/search?q=car` | mobile | 1.5 s | 14.4 s | 6.7 s | 4.9 MB | 503 KB | 92 |
| `/brands` | mobile | 2.2 s | 9.6 s | 2.4 s | 0.05 MB | 447 KB | 84 |

(TTFB from this machine includes a noisy last mile: TLS alone varied 0.3–6 s.)

### 5a. Before/after (A/B)

Both builds (`9bc3b6b8` and this branch) served by `next start` on this machine against the **live API**,
loaded alternately, same throttling; medians of 3 mobile runs / 2 desktop runs (`ab-*.json`). The API changes
are *not* live, so category/age-group tiles and the recommendation batch are still on the old path here.

| Page | Profile | Images | TBT | JS | LCP |
|---|---|---|---|---|---|
| `/categories/diecast` | mobile | 6,971 → **879 KB (−87%)** | 10.5 → **3.7 s (−64%)** | 465 → 340 KB | 3.8 → 4.4 s (runs 2.9–4.8 vs 3.7–5.3: within noise) |
| `/products/…` | mobile | 656 → **269 KB (−59%)** | 3.2 → **2.4 s (−26%)** | 453 → 456 KB | 4.7 → **3.7 s (−22%)** |
| `/categories/diecast` | desktop | 10,057 → **2,015 KB (−80%)** | 2.2 s → **0.01 s** | 486 → 488 KB | 6.4 → **3.9 s** |
| `/` | desktop | 28.8 → 23.4 MB (the rest are tiles: needs the API) | ≈0 → ≈0 | 469 → 473 KB | noisy (see below) |
| `/` | mobile | load event never fires within 90 s on either build until the API change is live | | | |

Desktop homepage LCP was dominated by 23–28 MB of tiles competing for bandwidth (samples ranged 1.3–26 s on both
builds). A controlled probe (desktop, 10 Mbps, 30 s) isolates the hero: **before**, desktop first downloaded the
hidden *mobile* hero crop, then the real hero at Low priority (done at 17 s), LCP **23.7 s**; **after**, one
crop, at High priority, done at 2.2 s, LCP **2.4 s**. Re-measure the homepage after the API deploy with
`node scripts/perf/measure.mjs --settle 20000 /`.

Browser API calls, mobile homepage visit with scrolling (`probe-api`): **22 → 12**. Banner impression POSTs went
from 14 fired at once to 3 (only banners actually seen, at most two in flight); once the API is live the
recommendation fallback (a 404 plus two single calls, as designed) becomes one batch call, so 12 → 10. On a
product page the five recommendation rails become one request: expected 10 → 6 calls once the API is live
(not yet measured).

## 6. What only lands when deployed / needs the owner

1. **Deploy the API first, then the storefront** (either order is safe; the storefront degrades to today's
   behaviour against the old API). The homepage tile savings (~37 MB) need the API change live.
2. **Media custom domain** (owner, DNS): R2 → `toy-ecom-media` → Settings → Custom Domains →
   `media.khilonajunction.com`; then set build var `NEXT_PUBLIC_MEDIA_ORIGIN=https://media.khilonajunction.com` on
   the `khilona-web` Workers build and redeploy. Reversible by unsetting. Do **not** bind or write the bucket.
3. **Bot Fight Mode / JS detections** (owner, security setting): costs ~0.7 s main thread per mobile page view at
   4× CPU. Decide whether the bot protection is worth it; nothing changed here.
4. **Do not buy Cloudflare Images** for the storefront: renditions already exist; on-demand transformation is no
   longer needed for product, gallery, banner or tile images.
5. Optional, test on a Workers preview version first (needs `wrangler login`): OpenNext
   `enableCacheInterception: true` and `doShardedTagCache({ regionalCache: true })` — expected ≤100 ms per cached
   page, not measured, so not enabled.

## 7. Security verification
- New endpoints are public, read-only, bounded (batch: ≤8 items, limit ≤24, strategy `^[a-z][a-z_]{1,39}$`) and
  use the same `OptionalAuth`/guest resolution as the existing single endpoint; no new caching headers, so nothing
  personalised is cached publicly.
- The variants memo is keyed by public media URL only; banner personalisation (login state, country) is unaffected.
- The API timeout applies to server-side GETs only; checkout, payments, OTP and auth writes are untouched.
- No credentials, env files, DNS, Cloudflare or Railway settings were read or changed.

## 8. Not done (and why)
- **Load testing**: not run. Load-testing production would affect real shoppers and there is no staging stack.
  Plan: k6 against a Workers preview version + a Railway PR environment.
- **Staging deploy**: Workers preview versions need `wrangler login` (not logged in on this machine).
- **Homepage priority split / predictive prefetch**: the homepage is already ISR (one cached HTML document, no
  per-visitor API waterfall); Next `<Link>` already prefetches in viewport. Not changed without measurements
  showing a gain.
- **DB indexes**: no slow query was found on the paths measured (API answers in ~100 ms); `media_assets.public_url`
  has no index, but the new lookup is memoised and runs at most once a minute per payload.

## 9. Deployment and rollback
- Tests: storefront `vitest` 411 passed, API `vitest` 1,533 passed / 12
  skipped (pre-existing), API DI graph resolved by booting `dist/app.module.js` with dummy env, storefront
  `next build` passes.
- Deploy: merge to `main` → Railway redeploys the API (no migration in this change); Workers Builds redeploys the
  storefront. Verify: `curl https://api.khilonajunction.com/v1/content/age-groups` shows `imageUrlVariants`;
  `/v1/cx/recommendations/batch?items=trending:4,new_arrivals:4` answers; then
  `node scripts/perf/measure.mjs --assert / /categories/diecast`.
- Rollback: Workers dashboard → khilona-web → Deployments → roll back; Railway → API → previous deployment →
  Redeploy. No schema or data change, so rollback is instant and lossless.

## 10. Live after deploy (25 Nov 2026)

`daa9f538` is on `main` in both repositories. The storefront and admin went live on Workers on 24 Nov at
15:18Z. The Railway API deploy stalled until the owner redeployed it. It is now live:
`/content/age-groups` returns `imageUrlVariants` for 7 of 7 groups, `/homepage/categories` returns
`imageVariants` for 11 tiles, and `/cx/recommendations/batch` returns 200.

Live mobile measurements taken after the storefront deploy, before the API was live
(`after-live-*.json`, same script and throttling as the baseline):

| Page | Before (live, 24 Nov) | After (live) |
|---|---|---|
| `/categories/diecast` | images 7.0 MB, TBT 12.5 s | images 0.95 MB, TBT 3.2 s |
| `/products/…` | LCP 6.9 s, images 656 KB | LCP 4.2 s, images 269 KB |
| `/` (homepage) | never finished loading in 90 s; up to 31 API requests in flight | loads; at most 2 API requests in flight |

Media domain: `media.khilonajunction.com` is connected to `toy-ecom-media`. Files are byte-identical to
`r2.dev` (8 of 8 sampled), `cf-cache-status: HIT`, `Cache-Control: public, max-age=31536000, immutable`,
404 for missing keys. `NEXT_PUBLIC_MEDIA_ORIGIN=https://media.khilonajunction.com` must be a Workers *build*
variable on `khilona-web`; it takes effect on the next build.
