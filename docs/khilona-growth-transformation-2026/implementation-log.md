# Implementation log (2026-10-30)

All changes are local and uncommitted. Nothing was pushed or deployed. No production data was written.

## Code changes

| # | Files | Root cause | Benefit | Tests | Rendered/live verification |
|---|---|---|---|---|---|
| 1 | `apps/api/src/modules/invoices/invoice.service.ts` (`assertIssuableSeller`) | none current; this hardens the new-invoice path | a reverted or mis-edited identity can no longer issue tax invoices under a retired GSTIN or TECHPOTLI | `apps/api/test/invoice-identity.spec.ts` (12, with real PDF text extraction; mutation run failed 3 as intended) | n/a (needs deploy plus a real order) |
| 2 | `database/scripts/run-migrate.cjs` | Drizzle journal has skipped migrations before; a skipped 0094 would break every invoice read | `seller_snapshot` columns guaranteed on boot (DDL only, backfill never replayed) | same spec, "boot-time schema guarantee" | — |
| 3 | `apps/web/app/(shop)/products/[slug]/page.tsx`, `brands/[slug]/page.tsx`, `explore/[type]/[slug]/page.tsx`, `apps/web/lib/seo/route-gates.ts` | any API error became `notFound()` / a noindex "Product Not Found" that streamed as 200 and was ISR-cached (97 of 483 products in the live crawl) | only a real API 404 means not found; transient errors throw, so ISR keeps the last good page and crawlers get a retryable 5xx | `lib/__tests__/route-gates.test.ts` (12) | local prod build: valid product, brand and explore pages 200; unknown ones 404 |
| 4 | `apps/api/src/common/guards/app-throttler.guard.ts`, `apps/api/src/config/{env.schema,config.service}.ts`, `apps/web/lib/api-client.ts` | storefront renders share a few Vercel IPs and hit the per-IP 300/min limit | opt-in `STOREFRONT_RENDER_KEY` exempts server-side catalogue GETs; never writes (OTP), never `/admin`, never from a browser | `apps/api/test/throttle-tracker.spec.ts` (+4), `apps/web/lib/__tests__/api-client-render-key.test.ts` (4) | inert until the key is set on both services |
| 5 | `apps/web/app/(shop)/explore/[type]/[slug]/` (moved out of `(listing)`, new `layout.tsx` gate and `loading.tsx`) | `(listing)/loading.tsx` wrapped the route, so unknown slugs streamed 200 | real 404 for unknown explore pages; URLs unchanged | `route-gates.test.ts` (`gateExploreLanding`, 5) | local prod build: `/explore/occasion/not-real-zz9` and `/explore/not-real-type/x` → 404 for Googlebot and Chrome; birthday-gifts and under-299 → 200 |
| 6 | `apps/web/components/layout/SkipLink.tsx` (restored), `SiteChrome.tsx` | removed in `7e8995fe` because it showed on non-keyboard focus (`focus:` classes) | WCAG 2.4.1 bypass back, revealed only on `:focus-visible`; `<main>` gets `outline-none` | `components/layout/SkipLink.test.tsx` (3) | local prod build: hidden on load; first Tab shows it (170×36, #FFD500 on #111827); Enter focuses `#main-content`; programmatic focus stays hidden |
| 7 | `apps/api/src/modules/catalog/catalog.service.ts` (`updateBrand`) | slug saved untrimmed, so the live brand for 292 products is `"khilona-junction "` | future saves trim; re-saving records the old slug for redirect | `apps/api/test/brand-slug-trim.spec.ts` (2) | live data still needs the admin re-save |
| 8 | `apps/web/lib/json-ld.ts` (`taxID`) | GSTIN missing from the organisation entity | machine-readable GSTIN from the same `BusinessIdentity` as invoices | `apps/web/lib/__tests__/business-identity-jsonld.test.ts` (3) | unit-level (built after the local server check) |

## Round 2 (2026-10-31): deployed

Round 1 was deployed as `c0c10b2f` (live 01:33 UTC). The owner then asked to "fix everything" and target LCP under 1 s. Round 2 is `2118bcad`…`8b7fce20` (storefront and API live 03:55 UTC) plus `e00d7877` (see Deployment below).

| # | Change | Root cause | Evidence / verification |
|---|---|---|---|
| 9 | `'KJ Rupee'` local font face for U+20B9, first in the sans and display stacks (`packages/ui/src/globals.css`, `packages/config/tailwind/tailwind.config.ts`) | ₹ is outside Inter/Manrope "latin", so one price downloaded Inter latin-ext (84 KB) on every page and Manrope latin-ext (15 KB) on PDPs | browser: only the two preloaded latin files load; `KJ Rupee` faces "loaded" from the device |
| 10 | Product and explore `loading.tsx` and gate layouts removed | ISR pages still shipped a skeleton and revealed content via an inline script, followed by a long layout task | local prod build: PDP HTML has no `B:0` skeleton; unknown slugs 404 natively |
| 11 | Query-less category URLs served from ISR via middleware rewrite to `/category-isr/...`; `CategoryHero` server component; chip rail client-only; `FilterSidebar` in Suspense; category loader rethrows non-404 | category route read `searchParams`, so every request was a fresh render (`x-vercel-cache: MISS`, `no-store`) | live: `X-Nextjs-Prerender: 1`, `X-Vercel-Cache: HIT`; `/category-isr/*` 404; `middleware-category-isr.test.ts` (12) |
| 12 | `content-visibility:auto` (`.cv-auto`, `.cv-auto-card`) on below-fold home sections, footer, listing cards ≥ 9 | first frame laid out ~2,300 nodes in one ~800 ms task (4× CPU) | live home: 14 deferred sections + footer |
| 13 | Compact first-visit consent notice (`CookieConsentBanner.tsx`) | no prompt at all since `7e8995fe`, so analytics saw almost nobody | `CookieConsentBanner.test.tsx` (4); screenshot at 375 px: one bar above the bottom nav, below z-sticky |
| 14 | "Bestseller" from orders; "Genuine Product" only for official-partner brands or a licence number | Bestseller = `isFeatured` (91 products); Genuine added to every product | `honest-badges.spec.ts` (6) |
| 15 | Google product category map for all 15 live categories, every path copied from Google's taxonomy file | map used seed slugs (2/15 mapped) and both mapped values did not exist in the taxonomy | `google-product-taxonomy.spec.ts` (4); 16/16 paths found verbatim in taxonomy-with-ids.en-US.txt |
| 16 | Migration 0095 (policies, support email, brand slug, Barbie → Fashion Dolls, FAQs); seed stops inserting FAQs | live policies named TECHPOTLI; Shipping Policy said charges "may vary"; refund policy had "[Insert Contact Number]"; `care@khilonaJunction.in` has no MX; FAQs were 2 questions × 4 copies, one claiming free shipping above ₹999 | PGlite replay with live policy text: 30 checks; live API after deploy: policies v2 with 0 TECHPOTLI, ₹49 rule present, 13 FAQs, brand 200, `fashion-dolls` 200, settings emails corrected (after the 1 h Redis cache expired) |
| 17 | FAQ page server-rendered with native `<details>` and FAQPage JSON-LD | FAQs were fetched in the browser after load (72 words for crawlers) | `faq-page.test.ts` (4); live `/faq` renders 13 `<details>` |
| 18 | Migration 0096 + `ensureCriticalSchema` create `slug_history`; resolver treats a failed history lookup as "no redirect" (`e00d7877`) | `slug_history` exists only in 0031, which the prod journal skipped: `/v1/seo/redirect` 500'd for every path, and 0095's two redirects were rolled back with the failing history insert | PGlite replay of the live state: 7 checks; `seo-redirect-resilience.spec.ts` (4). Live (after 2 h 20 m stuck on Railway): resolver fixed, `/categories/barbie-dolls` → 308 |
| 19 | Taxonomy writes and every API boot revalidate the storefront's `taxonomy`, `category`, `brand` and `collection` tags (`a6b8823c`) | Next's fetch cache only stores 200 refetches, so a 404'd slug keeps its old 200 on dynamic renders; catalogue writes never revalidated the storefront | `storefront-revalidate.spec.ts`; Next source `patch-fetch.js` line 624 (`res.status === 200`) |
| 20 | Revalidation URL reads `WEB_APP_URL`; boot logs accepted/total (`5e95381d`) | the helper (copied from the CMS service) read `WEB_URL`/`STOREFRONT_URL`, which the API config does not define, so production revalidations, CMS ones included, went to `localhost:3000` | `storefront-revalidate.spec.ts` (7). Whether the storefront accepts it depends on `REVALIDATE_SECRET` matching on both services (owner check) |

Verified but unchanged: rendered image alt text is present (stored alt is empty; the renderer falls back to the product name, and gallery thumbnails are correctly `alt=""` inside labelled buttons); the PDP already pre-selects an in-stock variant when the default has no stock.

## Documents created

`docs/khilona-growth-transformation-2026/`: all 27 requested files. CSVs were generated from live data by scripts kept in the session scratchpad (`collect.mjs`, `analyze.mjs`, `perf.cjs`, `trust.mjs`).

## Housekeeping

A tool hook created eleven 0-byte junk files from shell fragments during this session. Each was confirmed empty and created this session, then deleted. Pre-existing junk files from earlier sessions (listed in the opening `git status`) were left alone.

## Not changed (needs owner approval or data)

Policy page wording; consent banner mode; catalogue brand fields and the "Barbie Dolls" category; the "Genuine Product" and "Bestseller" badge rules; `google_product_category` mapping; fonts; R2 custom domain; any issued invoice; any production data.

## Skill execution log

| Skill | Used? | Why | Output |
|---|---|---|---|
| `superseo:page-audit` | Yes (loaded; POP hierarchy reference read) | template audits of home, PDP and category | Group A–D prioritisation in the technical and UX audits; title/H1 fixes deprioritised versus indexing defects |
| `superseo:keyword-deep-dive` | Yes | SERP reads for 9 queries, including Hinglish | `keyword-research-india.csv`, `keyword-to-url-map.csv` |
| `superseo:eeat-audit` | Yes | site-level trust scoring | `eeat-audit.md` (14/40) |
| `superseo:linkbuilding` | Instructions and phase tree read | Foundation-phase classification and tactic choice | `backlink-audit.md`, `digital-pr-plan.md` |
| `superseo:topic-cluster-planning` | Instructions read | hub-and-spoke for RC and gifting | roadmap publishing plan; hubs = category pages |
| `superseo:content-brief` | Instructions read | two briefs | in `semantic-gap-analysis.md` |
| `superseo:semantic-gap-analysis` | Not run in full | needs a page that ranks; no ranking data exists | entity/attribute gap table instead |
| `superseo:write-content` | Anti-slop ruleset read and applied to these reports; not used to publish | bulk publication needs approval; no first-party expertise captured yet | — |
| `superseo:improve-content` | Not used | no page has performance data to justify a rewrite | — |
| `superseo:featured-snippet-optimizer` | Not used | no page currently holds or ranks near a snippet (no data) | — |
| `superseo:expert-interview` | Not used | needs the owner or buyer as interviewee | recommended in `eeat-audit.md` |
