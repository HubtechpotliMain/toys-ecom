# Performance and Mobile CRO Audit: Khilona Junction storefront

Date: 2026-10-18. Scope: apps/web (Next 15.5 App Router, Vercel) on production https://www.khilonajunction.com.
Method: read-only. Live curl from the auditor's machine in India, local Lighthouse 12 runs, and code review at commit `5b9d207`.

Labels: **FACT** means measured or read directly. **ESTIMATE** means a derived number with stated assumptions. **HYPOTHESIS** means a testable claim that needs an experiment.

URLs tested:

| Key | URL |
|---|---|
| home | `/` |
| plp | `/products` |
| cat | `/categories/stem-toys` |
| pdp | `/products/ronaldo-football-player-action-figure-with-ball` (in stock, ₹475, MRP ₹525) |
| cart | `/cart` |
| search | `/search?q=car` (CRO only) |

---

## 1. Field data (CrUX)

- **FACT:** No field data was collected. Every PageSpeed Insights API call (mobile and desktop, 4 attempts with 20/40/60s backoff) returned `429`: "Quota exceeded … 'Queries per day'". That is the shared daily quota for keyless calls, so backing off within the same day cannot fix it. I stopped retrying after the home mobile and desktop attempts.
- **FACT:** As a result, this report has **no CrUX LCP/INP/CLS** (neither `loadingExperience` nor `originLoadingExperience`). Do not read anything below as field data.
- **To close the gap:**
  1. Re-run with an API key: `&key=…` on the same endpoint, or the CrUX API (`chromeuxreport.googleapis.com/v1/records:queryRecord`) with `formFactor=PHONE` for origin `https://www.khilonajunction.com`.
  2. Check Search Console, under Core Web Vitals.
  3. The site already has its own RUM: `components/performance/WebVitalsReporter.tsx`, mounted at `app/layout.tsx:133`. Its stored INP/LCP percentiles are the quickest field source if they are persisted.
- **ESTIMATE:** The origin may not meet the CrUX traffic threshold for URL-level data. Origin-level data is more likely to exist.

## 2. Lab data (local Lighthouse 12, mobile preset)

PSI was unavailable, so I ran `npx lighthouse@12 --form-factor=mobile --only-categories=performance` locally. Settings:
- Simulated throttling (Moto G Power profile, 4x CPU slowdown, slow 4G).
- Headless Chrome on a Windows laptop in India.
- **One run per URL.** Treat these as directional; PSI's servers usually score somewhat differently.

| Page | Score | FCP | LCP | TBT | CLS | Speed Index | Transfer | LCP element |
|---|---|---|---|---|---|---|---|---|
| home | 43 | 1.7 s | **5.9 s** | **5,310 ms** | 0 | 5.8 s | 1,914 KiB | hero `<img alt="Banner">` (BannerCard) |
| plp | 49 | 1.5 s | 5.3 s | 3,670 ms | 0 | 3.5 s | 1,806 KiB | first product-card image |
| cat | 54 | 1.5 s | 5.5 s | 1,420 ms | 0 | 2.6 s | 1,805 KiB | first product-card image |
| pdp | 53 | 1.6 s | 4.6 s | 2,070 ms | 0 | 4.3 s | 1,690 KiB | gallery slide 0 |
| cart | 43 | 1.7 s | **9.3 s** | 2,030 ms | **0.111** | 2.8 s | 1,710 KiB | recommendation-card image |

All of the above are **FACT** (lab).

### LCP phase breakdown (FACT, lab, ms)

| Page | TTFB | Load delay | Load time | Render delay |
|---|---|---|---|---|
| home | 704 | 855 | 789 | **3,569** |
| plp | 759 | 1,587 | 416 | 2,523 |
| cat | 681 | 1,604 | 554 | 2,644 |
| pdp | 750 | 1,004 | **2,718** | 98 |
| cart | 688 | **6,240** | 341 | 2,067 |

What the phases show:
- On home, plp and cat, the LCP image arrives on time but **paints 2.5–3.6 s late**. The main thread is busy (see TBT), so this is mostly a JS problem, not an image problem.
- On pdp, image download time dominates (2.7 s). The page preloads two gallery images, which split the bandwidth (see §4).
- On cart, the LCP element is a client-rendered recommendation rail. Its image is only discovered after JS runs (6.2 s load delay). Cart also has the only measured layout shift (CLS 0.111).

### Third-party cost, same on every page (FACT, lab)

| Entity | Transfer | Main-thread blocking (home) | Range across pages |
|---|---|---|---|
| Google Tag Manager | **~511 KiB** | **1,323 ms** | 612–1,323 ms |
| Facebook (fbevents.js) | **~269 KiB** | **1,153 ms** | 436–1,153 ms |
| Microsoft Clarity (loaded via GTM, not in repo code) | ~28 KiB | 181 ms | 112–181 ms |
| Google/Doubleclick Ads | 4 KiB | 0 ms | — |

- **ESTIMATE:** Third parties account for about 40–50% of TBT on home and pdp.

### Other lab opportunities (FACT)

- **Unused JavaScript:** 277–312 KiB on every page.
- Legacy JS: 20–24 KiB.
- Unused CSS: ~20 KiB.
- Responsive images: ~32 KiB.
- Offscreen images: 94 KiB (home only).
- `uses-rel-preconnect`: 300–427 ms (home, cart).
- Render-blocking resources: ~190 ms (3 CSS files: `850733ec…`, `806f08aa…`, `46290f86…`).
- Boot-up time: 8.7 s home, 5.9 s plp, 4.2 s pdp. Main-thread work: 14.8 s home.
- Passing audits: font-display, unsized-images. CLS is 0 everywhere except cart.

### Lab caveat (FACT, code)

`next.config` `htmlLimitedBots` includes `Chrome-Lighthouse`. Lighthouse and PSI therefore receive **blocking (non-streamed) metadata**, unlike real Chrome users. Lab TTFB and FCP can differ from what users experience. This is one more reason to rely on field/RUM data.

## 3. Server timing and caching

### TTFB with curl, 3 runs each, mobile UA, from India (FACT)

| Page | Runs (s) | Median | Cache-Control | X-Vercel-Cache | Matched path |
|---|---|---|---|---|---|
| home | 0.458 / 0.341 / 0.368 | 0.37 s | `public, max-age=0, must-revalidate` | **HIT** (Age 25) | `/` |
| plp | 0.539 / 0.630 / 0.498 | 0.54 s | `private, no-cache, no-store, max-age=0, must-revalidate` | **MISS** | `/products` |
| cat | 0.575 / 0.462 / 0.639 | 0.58 s | `private, no-cache, no-store…` | **MISS** | `/categories/[slug]` |
| pdp | 0.350 / 0.652 / 0.278 | 0.35 s | `public, max-age=0, must-revalidate` | **HIT** (Age 7) | `/products/[slug]` |
| cart | 0.464 / 0.317 / 0.534 | 0.46 s | `public, max-age=0, must-revalidate` | **HIT** | `/cart` |
| search | — | — | `private, no-cache, no-store…` | MISS | `/search` (`noindex, follow`) |

- **FACT:** `X-Vercel-Id` shows edge `bom1` (Mumbai) and function region `sin1` (Singapore).
- **ESTIMATE:** Even cache HITs take 0.28–0.65 s TTFB from this connection. A large share of that is client-side network RTT/TLS rather than server time. Re-measure from a datacenter vantage point before investing here.

### Is the prior "fully dynamic because of x-pathname" finding still true? Partly fixed.

- **FACT (fixed):** Middleware still sets `x-pathname` (`apps/web/middleware.ts:209`), but **no server code reads it any more**. The only remaining references are comments in:
  - `components/layout/Header.tsx:56`
  - `components/layout/SiteChrome.tsx:63`
  - `components/layout/mobile-discovery/MobileDiscoveryGrid.tsx:73`
- **FACT:** `app/layout.tsx` calls no `headers()` or `cookies()`. `lib/site-chrome.ts:11-18` fetches CMS chrome only. `app/(shop)/layout.tsx:3-4` wraps pages in `SiteChrome`.
- **FACT:** The only `next/headers` importer is `lib/auth-server.ts`.
- **Result:** Home, PDP and cart are now ISR and cached at the edge.
  - PDP opts in via `generateStaticParams(){return []}` plus `dynamicParams = true` (`app/(shop)/products/[slug]/page.tsx:17,29-32`).
- **FACT (still dynamic):**
  - `/categories/[slug]` declares `revalidate = 300` (`app/(shop)/categories/[slug]/page.tsx:8`). But both `generateMetadata` and the page `await searchParams` (`:15-22`), which forces dynamic rendering. **That route-level `revalidate` therefore has no effect**; only the fetch-level cache in `lib/api.ts` applies. Response: `no-store`, MISS on every request.
  - `/categories/[slug]/[sub]` behaves the same way (`[sub]/page.tsx:16,23-30`).
  - `/products` (`app/(shop)/products/page.tsx:19,31-32`) behaves the same way.
- **HYPOTHESIS:** Rendering the base category and subcategory page as static/ISR, and handling the filter, sort and page variants either client-side or as a separate dynamic segment, would cut category TTFB from about 0.58 s to about 0.35 s (the measured HIT level). It would also make category pages prefetchable.
  - Metric: category-page TTFB p75 and LCP p75 in RUM; X-Vercel-Cache HIT ratio.
- **FACT:** Middleware runs on every page request (`middleware.ts:248`): a silent token refresh, plus a guest_id cookie for first-time visitors (`:195-220`). For first-time visitors the response carries `Set-Cookie`. ISR HITs still served correctly in testing.

## 4. Rendering findings (file:line)

### 4.1 Global JS on every page

- **FACT:** GTM is injected with `strategy="afterInteractive"` (`app/layout.tsx:107-117`). It loads before consent and has no Consent Mode default (no `gtag('consent','default',…)` call).
- **FACT:** `CookieConsentBanner` writes consent to localStorage and POSTs it to the API (`components/security/CookieConsentBanner.tsx:57-72`). It never pushes the choice to `dataLayer` or gates GTM. The Meta Pixel is GTM-owned (`lib/meta-pixel.ts:60-67`, `components/analytics/MetaPixel.tsx:10-13`), so it also loads regardless of consent.
- **FACT:** This consent gap is both a privacy/compliance concern (DPDP Act 2023) and a cost issue: about 780 KiB and up to about 2.5 s of main-thread work for GTM plus Facebook on home (lab).
- **FACT:** framer-motion `^11.15.0` is imported directly (`motion`, not `LazyMotion`/`m`) in **30 files**, including always-mounted chrome. That pulls the full motion bundle into the shared client graph. Examples:
  - `components/layout/mobile-nav/MobileNavigation.tsx:5`
  - `components/layout/mega-menu/DesktopMegaMenu.tsx`
  - `components/search/overlay/SearchInput.tsx:5`
  - `components/cart/mini-cart/MiniCartDrawer.tsx`
  - `components/products/card/ProductCardWishlist.tsx:4`, which is on every product card
  - `components/products/pdp/ProductBuyBox.tsx:6,164,322`
  - `components/banners/BannerCard.tsx:5,141`
- **FACT:** No `LazyMotion` or `domAnimation` is used anywhere. `next.config` excludes framer-motion from `optimizePackageImports` on purpose (comment at `:77-78`).
- **ESTIMATE:** framer-motion's full `motion` bundle is about 30–35 KiB gzip. `LazyMotion` + `m` + `domAnimation` is about 15 KiB, and CSS transitions would be zero for simple cases (the wishlist heart tap, the add-to-cart bump). This is part of the 277–312 KiB "unused JS".
- **FACT:** Every product card is a client component tree: `components/products/card/BoardingPassProductCard.tsx:1`, plus `ProductPrice`, `ProductRating`, `ProductBadge` and `ProductDispatch` (`ProductDispatch.tsx:1`), each with `'use client'`. Price, rating, badge and dispatch are pure display. Only the wishlist button, the Add-to-cart button and Quick View need the client.
  - **HYPOTHESIS:** A server card with small client "islands" for those actions would reduce PLP hydration and TBT. Metric: lab TBT on /products and /categories/*; RUM INP p75.

### 4.2 Fonts

- **FACT:** There are 4 `next/font/google` families (`app/layout.tsx:17-51`):
  - Manrope 700/800 and Inter: preloaded.
  - Roboto 400/500/700: not preloaded, used for the filter drawer and sort control.
  - Cormorant Garamond 600 italic: not preloaded.
- **FACT:** All use `display: 'swap'` and `adjustFontFallback`. HTML shows 2 font preloads. CLS is 0, so fonts are not a current problem.
- **HYPOTHESIS:** Replacing Roboto with Inter for the filter/sort UI would remove up to 3 font files on PLP. Low impact.

### 4.3 Homepage

- **FACT:** The LCP is the first `BannerCard` image (`components/banners/BannerCard.tsx:150-200`).
  - In the HTML it is not lazy-loaded and has a matching `<link rel="preload" as="image" imageSizes="100vw">`, which is good.
  - The `<img>` carries **no `fetchpriority="high"`** attribute.
  - Its source is a PNG (`…khilonajunction_HERO.png`), transcoded by `/_next/image` to AVIF/WebP, so the raw format is acceptable.
- **FACT:** Entrance animation is correctly skipped for priority banners (`BannerCard.tsx:121-125`). Even so, 12 other elements render server-side with `style="opacity:0"` and depend on hydration to appear.
- **FACT:** Home HTML is 672 KB uncompressed and 54 KB compressed, with 111 `<img>` tags. About 45 are lazy `alt="Banner"` images, many duplicated per breakpoint (`sizes="100vw"` and `sizes="min(80vw,1440px)"` for the same file).
  - **HYPOTHESIS:** Trimming the RSC payload and the duplicated banner markup would reduce parse time and the 3.6 s render delay.

### 4.4 Product page

- **FACT:** There is **no data waterfall**. The page makes one API call, `catalogApi.getProduct(slug)` (`app/(shop)/products/[slug]/page.tsx:59,102`, `lib/api.ts:91-94`), cached for 300 s with tags `product` and `product:{slug}`.
  - `generateMetadata` and the page make the same call; Next's fetch memoization deduplicates them.
  - The whole PDP renders from that single response (`ProductPageLayout.tsx:44-155`).
- **FACT:** Description, specs, FAQ and editorial blocks are server-rendered eagerly (`ProductPageLayout.tsx:80-96,141-144`).
- **FACT:** Gift, frequently-bought-together, reviews, Q&A, toy assistant and recommendations are behind `LazySection` plus `next/dynamic` (`:18-38,98-117,146-152`). This is a good split.
- **FACT:** Client components in the PDP: `ProductHero`, `ProductGallery`, `ProductBuyBox`, `ProductTabs`, `ProductOffers`, `ProductReturnPolicy`, `ProductShippingPincode`, `ProductStickyBar`, `VariantSelector`, `ProductReviews`, `ProductQA`, `ProductRecommendations`, `ProductFrequentlyBoughtTogether`, `ProductToyAssistant`.
  - `ProductHero` (`components/products/pdp/ProductHero.tsx:1`) is a client component, so the whole above-the-fold area hydrates as one unit.
  - `ProductTabs` (client) carries the crawlable specs; it is SSR'd, but its full text ships twice (HTML plus RSC payload).
  - `ProductReturnPolicy` and `ProductOffers` are mostly static text and could be server components with a small client toggle or copy button.
- **FACT:** LCP image settings:
  - Gallery slide 0 uses `priority` (`ProductGallery.tsx:302-323`) with `sizes="(max-width: 768px) 100vw, (max-width: 1280px) 55vw, 640px"`.
  - The HTML contains **two** gallery image preloads: slide 0 (`…Football_Player_Action_Figure.webp`) and slide 1 (`…Soccer_Star_Figure.webp`), both with the full srcset.
  - Slide 1 is meant to be `loading="eager"` only (`:268,317`), so the source of its preload is unconfirmed.
  - **HYPOTHESIS:** The second preload competes with the LCP image, which matches the 2.7 s LCP load time. Metric: lab LCP "load time" phase and RUM LCP p75 on PDP after removing it.
- **FACT:** The `/_next/image` config has `deviceSizes [640…1920]` and AVIF/WebP formats, with `minimumCacheTTL` of 31 days (`next.config:53-66`). These are good settings.

### 4.5 Cart

- **FACT:** The lab LCP is a recommendation-card image discovered only after client JS (6.2 s load delay), and cart has CLS 0.111.
- **HYPOTHESIS:** Reserving height for the cart's recommendation rail, or server-rendering its first row, would remove the CLS and pull LCP below 4 s. Metric: lab and RUM CLS/LCP on /cart.

## 5. CRO findings (mobile, 375px; from curl'd HTML and code)

### Product page (pdp)

| Element | Status | Evidence |
|---|---|---|
| Price, strike-through, % off, "You save ₹50", "Inclusive of all taxes" | Present | FACT: `ProductPricing.tsx:23-39`; HTML shows ₹475 / ₹525 / 10% OFF / You save ₹50 |
| **"MRP" label on the strike price** | **Missing** | FACT: `ProductPricing.tsx:27-28` renders a bare strike-through. HYPOTHESIS: labelling it "MRP ₹525" builds trust in India and may also be a Legal Metrology/E-commerce Rules disclosure point (confirm with counsel). |
| Stock state, "Only N left" | Present | FACT: HTML "✓ In Stock"; `ProductBuyBox.tsx:225` |
| Add to Cart and Buy Now above the fold, plus a sticky bar | Present | FACT: `ProductBuyBox.tsx:320,331`; `ProductStickyBar.tsx:55` is fixed above the bottom nav and `md:hidden` |
| Quantity stepper with total | Present | FACT: `ProductBuyBox.tsx:274-298` |
| **Delivery ETA without user action** | **Missing** | FACT: the PDP shows "Delivery to your location / Check" and gives an ETA only after a 6-digit pincode is entered (`ProductShippingPincode.tsx:13-26,65`). |
| **PDP reuses the saved pincode** | **No** | FACT: `stores/location-store.ts:28` says the pincode is "reused across header / PDP / cart / checkout", but `ProductShippingPincode.tsx:13` starts from `useState('')` and never reads the store. Only `HeaderLocationButton`, `LocationModal` and `LocationAutoPrefill` consume it. |
| **COD messaging next to the buy box** | **Missing for this product** | FACT: the trust strip comes from API `product.trust` (`lib/product-view/adapters.ts:206-211`). For this product it shows "Genuine Product · Easy Returns · Secure Payment · Fast Delivery". COD appears only in the site-wide marquee and footer. |
| Returns | Present | FACT: "7-Day Return Policy" plus 3 bullets and "Show 3 more" (`ProductReturnPolicy.tsx`) |
| Offers / coupon | Present | FACT: "Free shipping on orders above ₹200", "FLAT100 — ₹100 off orders above ₹999", Copy button (`ProductOffers.tsx`) |
| Gallery | Present: 4 images, "1 / 4" counter, swipe, thumbnails | FACT: `ProductGallery.tsx` |
| **Reviews / ratings** | **None on this product, and on all 5 sampled API products** (`averageRating:null, reviewCount:0`) | FACT: API `/v1/products?limit=5`. Reviews sit below the fold in a LazySection. |
| Breadcrumbs on mobile | Hidden (back arrow instead) | FACT: `page.tsx:169-173` |

### Category page (cat: STEM Toys, 8 products)

| Element | Status | Evidence |
|---|---|---|
| Sort and Filter sticky toolbar | Present. Sort options: Newest, Bestsellers, Price ↑/↓. **Default is "Newest".** | FACT: HTML; `CategoryPageView.tsx:186` `parseSort` |
| **Brand facet scoped to the category** | **No** | FACT: lists 10 brands plus "See More (22)" from the global brand list (`CategoryPageView.tsx:121-133`, `getBrands()` `.slice(0,40)`), while the page itself says only "Generic" and "Khilona Junction" are in STEM Toys. Most brand choices lead to zero results. |
| Age, price, discount and availability facets | Present (age list is global, not counted) | FACT: HTML |
| Card info: brand, title, price, MRP strike, % off, dispatch, Add Cart, Quick View | Present | FACT: HTML |
| **"Ships Tomorrow · Free" accuracy** | **Hard-coded default** | FACT: `components/products/card/types.ts:150-153` falls back to `label 'Tomorrow'` and `freeDelivery: product.freeDelivery !== false`, so every in-stock card claims next-day dispatch and free delivery. This conflicts with the PDP's "Free shipping on orders above ₹200" and its pincode-gated ETA. |
| Ratings on cards | None (no reviews exist) | FACT |
| Relevance | A storage suitcase (₹1,999) appears in STEM Toys via the "Toy Storage Box" subcategory | FACT: HTML |
| "Check Delivery Details" pincode at the top of the PLP | Present | FACT: HTML |

### Search (`/search?q=car`)

- **FACT:** 96 results in 202 ms. Default sort is "Recommended". The ranking is poor; the top 9 results are:
  1. Spider Superhero Bobblehead for Car & Desk
  2. Superhero Bobblehead (Car Dashboard)
  3. Rechargeable Learning **Card** Reader
  4. Walking Tiger
  5. Unicorn Walkie Talkie
  6. Jumping Rabbit
  7. Dress-Up Beauty Case
  8. Helicopter
  9. Animal Learning Book
- The first actual car (RC Stunt Car) is at **position 10**. Card games (via "Card") follow at 11–13. Die-cast car sets and the car kit come much lower.
- **HYPOTHESIS:** The engine matches the prefix "car" inside "card" and gives no boost to category or title-start matches. This is the largest CRO defect found.

## 6. Ranked recommendations

Impact and confidence are relative (H/M/L). Effort: S < 1 day, M 1–3 days, L > 3 days. Every item is a **HYPOTHESIS** unless marked otherwise. Each says what to measure.

| # | Recommendation | Impact | Conf. | Effort | Risk | Metric / test |
|---|---|---|---|---|---|---|
| 1 | **Fix search relevance**: whole-word/title-start boost, category boost, stop "car" matching "card", and use in-stock-first ordering as the default. (API side, not apps/web.) | H | H | M | M (ranking changes) | Search exit rate, search→PDP CTR, search→add-to-cart rate. A/B on 50% of queries. |
| 2 | **Gate GTM and Meta on consent, and defer them.** Add a Consent Mode v2 default (`denied`) before GTM; push the banner choice to `dataLayer`; load GTM on consent or after `requestIdleCallback`/first interaction. Audit the GTM container (Clarity, Facebook) for unused tags. | H (TBT −1 to 2.5 s lab) | H for perf, M for revenue | S–M | M (attribution loss; coordinate with ads owner) | Lab TBT; RUM INP p75; Meta/Google conversion-match rate before vs after. Compliance benefit (DPDP) is a FACT gap. |
| 3 | **Show a delivery ETA on the PDP without typing**: read `useLocationStore` in `ProductShippingPincode`, auto-run the estimate for a saved pincode, and show a "Delivery by {date}" line beside the price. | H | M | S | L | PDP add-to-cart rate; pincode-check usage; A/B test. |
| 4 | **Make dispatch/free-shipping claims on cards truthful** (`card/types.ts:150-153`): use real data, or drop the default "Tomorrow"/"Free". | M (trust) | M | S | L | Cart abandonment at the shipping-fee step; support tickets about delivery promises. |
| 5 | **Add COD to the PDP trust strip** (via API `product.trust` defaults or a store-wide rule) and label the strike price "MRP". | M | M | S | L | PDP→checkout rate; COD share. A/B test. |
| 6 | **Scope category facets to the category**: brand and age counts from the category's result set; hide zero-result options. | M | H | M | L | Filter usage → zero-result rate; PLP→PDP CTR. |
| 7 | **Make the base category/subcategory/products routes ISR**: stop awaiting `searchParams` in the base render; move filter/sort/page into a client-fetched layer or a separate route. | M (TTFB −0.2 s est.) | M | M–L | M (SEO canonical/pagination behaviour must be preserved) | X-Vercel-Cache HIT ratio; category TTFB/LCP p75 (RUM). |
| 8 | **Cut shared client JS**: switch framer-motion to `LazyMotion`+`m`+`domAnimation`, or CSS, in always-mounted chrome and cards (ProductCardWishlist, MobileNavigation, SearchInput, BuyBox); make product cards server components with client islands. | M (−30 to 60 KiB, lower TBT) | M | M | L–M | Lab "unused JS" and TBT; RUM INP p75. |
| 9 | **PDP LCP**: remove the slide-1 preload (keep slide 0 `priority` only) and confirm `fetchpriority="high"` on slide 0 and the home hero. | M (PDP LCP −0.5 to 1 s lab est.) | M | S | L | Lab LCP load-time phase; RUM LCP p75 on /products/*. |
| 10 | **Cart**: reserve space for, or server-render, the recommendation rail. | L–M | M | S | L | Cart CLS (lab 0.111 → <0.1) and LCP. |
| 11 | **Default category sort**: test "Bestsellers" (or in-stock+popularity) against "Newest". | M | L–M | S | L | PLP→PDP CTR, revenue per PLP session. A/B test. |
| 12 | **Review acquisition**: post-delivery review request. Zero reviews across the sampled catalog removes social proof and rating rich results. | M–H (long term) | M | M | L | Review count per product; PDP conversion for reviewed vs unreviewed products. |
| 13 | **Housekeeping**: drop the dead `x-pathname` header (`middleware.ts:209`) or document why it stays; consider Inter in place of Roboto for filter UI; dedupe per-breakpoint banner `<img>` markup on home. | L | H | S | L | HTML bytes; font requests. |

## 7. Limitations

- **No CrUX field data** (PSI daily quota 429). Lab numbers come from one local Lighthouse run per URL under simulated throttling. TTFB was measured from one consumer connection in India.
- The second PDP preload was observed in HTML, but its code source was not confirmed.
- The GTM container's contents (Clarity, Facebook, consent triggers) are configured outside the repo and were inferred from the network summary only.
- Checkout and payment code was not reviewed (out of scope).
- Revenue impacts are hypotheses; none were A/B-tested.
- Evidence is bound to production as fetched on 2026-10-18 and repo HEAD `5b9d207`. The working tree has untracked `apps/web/null` and `docs/seo-audit-2026-10/`; no code was modified.
