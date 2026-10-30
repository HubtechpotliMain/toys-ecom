# Performance baseline and optimization — PROVISIONAL

**No fresh Lighthouse/PSI/CrUX measurement was taken in this run.** PageSpeed Insights returned HTTP 429 (daily keyless quota) in the 2026-10-18 audit and no API key is available; no before/after comparison is therefore possible. Figures below are labelled by source.

## Measured today (HTTP, not a lab trace)

| Metric | Home | Sample PDP | Sample category (`/categories/diecast`) |
|---|---|---|---|
| HTML bytes (uncompressed) | 605,161 | 282,190 | ~(see crawl CSV `bytes`) |
| HTML over the wire (gzip) | 67,791 | 38,350 | 42,901 |
| TTFB (single curl) | 0.46 s | — | — |
| Elements in server HTML | 2,728 | 1,165 | — |
| `<img>` tags / lazy | 106 / 102 | 14 / 10 | 36 / 30 |
| Cache headers | `public, max-age=0, must-revalidate`, `X-Vercel-Cache: STALE`, `X-Nextjs-Prerender: 1` | | |

Median PDP HTML across 462 products: 277,116 bytes.

## Carried forward (2026-10-18 local Lighthouse 12, mobile, one run each — directional)

Home 43 (LCP 5.9 s, TBT 5.3 s), PLP 49, Category 54, PDP 53, Cart 43 (CLS 0.111). Render delay and main-thread JS dominate, not image bytes. Full detail: `../seo-audit-2026-10/performance-cro.md`. These may no longer describe production.

## Findings

- **I-15** The homepage serializes every slider slide (38 banner `<img>`s). Only slide 1 is eager; others are lazy so network cost is modest, but HTML/DOM and hydration cost grow with each slide. Optimisation candidate: mount slide 1 only, hydrate the rest idly. **Do not ship without a before/after trace.**
- Hero: preloaded (`<link rel=preload as=image>` with responsive srcset) and not lazy. The supplied "hero is lazy-loaded" claim is not true for current production. No explicit `fetchpriority="high"` on the hero; adding it is low-risk but its effect is unmeasured.
- Fonts are preloaded woff2 (2 files). 3 CSS files are render-blocking by Next design.
- Product/banner images pass through `/_next/image` (responsive `srcset`, `sizes` set). Aspect-ratio mismatch and oversize claims from the checkers were not reproduced per image.
- Third-party hotlinked images bypass optimisation (I-04).

## Next measurement (to unblock)
1. Create a PageSpeed API key or use Search Console CWV report; capture home, `/categories/diecast`, a PDP and a blog post, mobile + desktop.
2. Query CrUX API for the origin (PHONE).
3. Use the repo's own `WebVitalsReporter` data if persisted.
4. Re-run after any change under identical device/throttling.
