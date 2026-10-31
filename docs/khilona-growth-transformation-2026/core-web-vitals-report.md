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

## Changes this session and before/after

**No performance-targeted code change was made**, so no before/after delta is claimed. The changes that touch rendering (explore route moved below its own loading boundary; product, brand and explore pages throwing instead of caching "not found") do not change the bytes or requests of a successful page. The only measurable effect is that crawl bursts stop producing cached error pages.

## Recommended performance work, in order

1. Font audit: keep Manrope and Inter; check where Roboto and Cormorant actually render, and drop or subset them. Expect about −80 to −110 KB on every page. Measure with the same script.
2. Owned image for the Amazon-hosted category tile.
3. Eager-load only the first visible row of category circles on mobile.
4. Get field data: add the property to Search Console (Core Web Vitals report) and use a CrUX API key. Treat lab numbers as diagnostics only.
