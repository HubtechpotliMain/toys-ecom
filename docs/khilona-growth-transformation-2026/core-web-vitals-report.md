# Core Web Vitals and performance report (2026-10-30)

## What could and could not be measured

| Source | Status |
|---|---|
| CrUX field data (real users) | **Not available.** The PageSpeed Insights API's anonymous daily quota was exhausted, and there is no CrUX API key or Search Console access. Field data is what Google uses. Nothing below substitutes for it. |
| Lighthouse | Local install broken (`lighthouse@12.6.1` cannot resolve `legacy-javascript`). Not used. |
| Lab measurement used | Real Chrome (Playwright) against the **live** site: mobile viewport 412×823 @1.75x, 4× CPU slowdown, **applied** network throttling of 150 ms RTT and 1.6 Mbps down / 750 kbps up (roughly "slow 4G"), cache disabled, median of 3 runs. Script: `perf.cjs` in the session scratchpad. Applied throttling is harsher and noisier than Lighthouse's simulated throttling, so compare these numbers with each other, not with PSI scores. |

## Baseline (live, before any change)

| Template | TTFB | FCP | LCP | CLS | DOM nodes | Requests | Transfer | JS | Images | Fonts |
|---|---|---|---|---|---|---|---|---|---|---|
| Home `/` | 296 ms | 2.82 s | **3.19 s** | 0.000 | 2,688 | 66 | 965 KB | 361 KB | 359 KB | 155 KB |
| Product (Eggy Boy) | 370 ms | 2.40 s | **2.62 s** | 0.000 | 1,057 | 72 | 894 KB | 452 KB | 118 KB | 171 KB |
| Category (Musical Toys) | 276 ms | 2.10 s | **3.12 s** | 0.000 | 2,327 | 80 | 938 KB | 435 KB | 198 KB | 155 KB |
| Explore (Birthday gifts) | 218 ms | 2.39 s | **2.39 s** (text) | 0.000 | 1,714 | 84 | 1,093 KB | 474 KB | 269 KB | 155 KB |

Unthrottled desktop load of the live homepage in the browser pane: 71 requests, 3,247 DOM nodes (includes the hidden mobile drawer).

## Previously reported issues, re-checked

| Report | Finding today |
|---|---|
| About 3,288 DOM nodes | 3,247 (desktop) / 2,688 (mobile viewport). Still large, but not a CWV failure on its own. |
| 131 requests in one snapshot | 66–84 requests per template on mobile |
| LCP 2.74–4.8 s | 2.4–3.2 s under this throttling profile |
| Hero image lazy-loaded despite being LCP | **Not true now.** The hero is preloaded (`<link rel=preload as=image imagesrcset=…>`), has no `loading=lazy`, and is the LCP element |
| Oversized images | LCP image served via `/_next/image` at `w=750`, `q=75` for a 412 px viewport at 1.75x. Appropriate |
| Render-blocking resources | 2 preloaded fonts (Manrope, Inter) and about 35 KB CSS. JS is not render-blocking |
| CLS | 0.000 on every template |

## Where the time goes (mobile LCP > 2.5 s on home and category)

1. **Fonts: 155–171 KB per page.** Four families are declared in `app/layout.tsx`: Manrope 700/800 and Inter (preloaded), Roboto 400/500/700 and Cormorant Garamond 600 (not preloaded, but downloaded when used). On slow 4G that is about 0.8 s of bandwidth competing with the hero image. Biggest single lever. Needs a design decision on whether Roboto and Cormorant must stay.
2. **Six lazy images inside the first mobile viewport on home** (category circles). They are not the LCP, but they arrive late. Consider eager loading for the first row only.
3. **A homepage category tile hot-links `m.media-amazon.com`.** That adds a third-party connection, and it is someone else's product photo. Replace it with an owned image (content fix in CMS).
4. **Browser API calls go to `toy-junction-production.up.railway.app`** (`NEXT_PUBLIC_API_URL`), while the server uses `api.khilonajunction.com`. Pointing the public variable at the branded host keeps one consistent origin. CORS for that origin must be confirmed first.
5. JS 360–475 KB transfer per page under a 4× CPU slowdown. Long tasks were not profiled this session.

## Round 1 (30 Oct): no performance change

Round 1 changed no bytes or requests of a successful page. Its only measurable effect was that crawl bursts stopped producing cached error pages.

## Round 2 (31 Oct): what was changed and why

The owner asked for LCP under 1 second. A timeline trace (Playwright + CDP, with hooks on React's Suspense reveal functions and long-task and paint observers) showed where the time went on the slow-4G category page: first paint at about 2.6 s showed only the loading skeleton; the real content was revealed at about 3.2 s; then one 832 ms main-thread task (style, layout and paint of about 2,300 nodes) ran before the product image could paint at 4.35 s, although it had downloaded long before.

| Change | Cause it removes |
|---|---|
| `'KJ Rupee'` local font face for the ₹ sign | ₹ is outside Inter's "latin" subset, so every page downloaded Inter latin-ext (84 KB), and product pages Manrope latin-ext (15 KB) |
| No `loading.tsx` on product and explore pages | ISR pages shipped a skeleton and revealed content via an inline script, adding the reveal throttle and a layout pass |
| Query-less category URLs served from ISR | every category request was a fresh server render (`x-vercel-cache: MISS`) |
| `content-visibility:auto` below the fold | the first frame laid out every off-screen rail, card and the footer |

## Round 2: before and after

**Controlled A/B (the trustworthy delta).** The release before round 2 (`c0c10b2f`) and the round-2 storefront were built locally and served side by side, and measured with interleaved runs (before, after, before…; 5 each, median). Same machine, same API, same throttling (mobile 412 px; "4G" = 2× CPU, 40 ms RTT, 9 Mbps; "slow 4G" = 4× CPU, 150 ms RTT, 1.6 Mbps). TTFB is near zero locally, so production adds the CDN round-trip on top.

| Profile | Page | LCP before | LCP after | Change | Total blocking time | Fonts |
|---|---|---|---|---|---|---|
| 4G | Product | 1,088 ms | **440 ms** | −60% | 513 → 559 ms | 170 → 72 KB |
| 4G | Category | 1,280 ms | **796 ms** | −38% | 696 → 737 ms | 155 → 72 KB |
| 4G | Home | 660 ms | 732 ms | none (noise) | 1,066 → 945 ms | 155 → 72 KB |
| Slow 4G | Product | 3,088 ms | **1,448 ms** | −53% | 2,342 → 2,010 ms | 170 → 72 KB |
| Slow 4G | Category | 3,976 ms | **2,324 ms** | −42% | 3,284 → 2,588 ms | 155 → 72 KB |
| Slow 4G | Home | 2,436 ms | 2,596 ms | none (noise) | 4,844 → 3,809 ms | 155 → 72 KB |

DOM node counts are unchanged by design: content-visibility skips rendering work, not content.

**Production samples (live site, same profiles, 5 runs, median).** Taken an hour apart; TTFB from this machine to Vercel's edge rose by 100–250 ms between the two runs, so these are not a clean comparison:

| Profile | Page | Before (`c0c10b2f`) | After (`8b7fce20`) | TTFB before → after |
|---|---|---|---|---|
| Desktop | Home | 1,372 ms | 1,584 ms | 352 → 522 ms |
| Desktop | Product | 968 ms | 1,452 ms | 385 → 527 ms |
| Desktop | Category | 1,688 ms | 1,472 ms | 368 → 575 ms |
| 4G | Home | 1,172 ms | 1,328 ms | 397 → 452 ms |
| 4G | Product | 1,576 ms | 1,324 ms | 260 → 434 ms |
| 4G | Category | 1,852 ms | 1,876 ms | 243 → 399 ms |

The slow-4G production "after" run was interrupted; the earlier slow-4G baseline was home 3.88 s, product 3.44 s, category 3.26–4.50 s.

## Against the "LCP under 1 s" target

- **Reached in the controlled measurement on 4G for product (0.44 s) and category (0.80 s) pages**, and home is 0.73 s. On the live site, the CDN round-trip from this machine (250–575 ms TTFB) is added on top, so live 4G samples are 1.3–1.9 s.
- **Not reachable on slow 4G** (1.6 Mbps, 150 ms RTT, 4× CPU): the HTML, CSS and fonts alone take longer than a second to arrive. Product and category pages roughly halved, to 1.4–2.3 s; Google's "good" threshold is 2.5 s.
- **Real-user (field) data is still the missing measurement.** Lab profiles are diagnostics. Verify the site in Search Console and read its Core Web Vitals report after 28 days of traffic.

## Recommended next performance work

1. Home: its LCP is the hero banner image; the next lever is a smaller hero (AVIF at the displayed size) and fewer client components hydrating on load (total blocking time is still 3.8 s on slow 4G).
2. Reduce the HTML payload: the home page document is 585 KB uncompressed (188 KB of it is the React Server Components payload for product cards); trim the card props sent to the client.
3. Owned image for the Amazon-hosted homepage category tile.
4. Field data: Search Console Core Web Vitals and a CrUX API key.
