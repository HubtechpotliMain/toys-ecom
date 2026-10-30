# Technical SEO audit — 2026-10-30

Labels: **Verified defect**, **Verified improvement opportunity**, **Tool-dependent observation**, **Hypothesis requiring access**, **Not applicable**. Evidence: live fetch of production on 2026-10-30 (HTTP from the auditor's machine) plus repository reads. Raw data: `crawl-and-indexability-inventory.csv`.

## 1. Crawl baseline (all 579 sitemap URLs fetched)

| Check | Result | Label |
|---|---|---|
| Status codes | 579 / 579 return 200 | Verified |
| Canonical = sitemap URL | 579 / 579 match | Verified |
| `noindex` URLs listed in sitemap | 0 | Verified |
| Exactly one `<h1>` | 579 / 579 | Verified |
| Missing title / meta description | 0 / 0 | Verified |
| Duplicate titles / descriptions / H1 | 0 / 0 / 0 | Verified |
| Titles over 65 chars | 38 | Verified improvement (P3) |
| Descriptions under 70 chars | 5 | Verified improvement (P3) |
| Pages under 150 words (non-product) | 0 | Verified |
| Requests slower than 3 s | 3 (cold ISR) | Tool-dependent |
| Segment sizes | pages 17, categories 61, brands 1, collections 4, explore 19, blog 15, products 462 | Verified |

Product sitemap (462) equals the Merchant feed (462 `<item>`); every product URL is in the feed. The catalogue is therefore **462, not 350–360**, and was 457 a day earlier.

## 2. Host, protocol, robots

- Canonical host is `https://www.khilonajunction.com`, no trailing slash. `http://khilonajunction.com` takes two redirects (308 → `https://khilonajunction.com` → 308 → `https://www…`). **Improvement (I-09).**
- `robots.txt` is valid. It blocks `/api/`, `/_next/data/`, cart/checkout/account/auth, `/search`, `/wishlist`, `/compare`, two explore tools and sort/price/discount/stock/view query strings; lists the sitemap index. Nothing indexable is blocked. **Verified, no defect.** The "Disallow directives need review" item in the supplied report is correct behaviour.
- `/index` returns 200 with canonical = `/`. Harmless duplicate, canonical handles it.

## 3. Status behaviour for unknown URLs

| Probe | Status | Label |
|---|---|---|
| `/products/zzz-nope` | 404 | Verified — the earlier skeleton-then-`notFound()` problem is fixed for products |
| `/categories/zzz`, `/blog/zzz`, `/explore/zzz` | 404 | Verified |
| `/brands/zzz` | 200, `noindex, nofollow` | **Verified defect (I-03)**; owner's staged local move fixes it, not deployed |
| `/collections/zzz` | 200, `noindex, follow` | **Verified defect (I-03)** — same root cause: route lives under `app/(shop)/(listing)/loading.tsx`, which sends a 200 shell before `notFound()` |

## 4. Sitemap and feed integrity

- Fetching: `lib/seo/sitemap.ts` pages through `catalogApi.getProducts` at the supported page size and rethrows on error at runtime (swallowing only during the build phase). The earlier page-size-cap defect is not present: 462 URLs produced.
- **Verified defect (I-02):** every product `<lastmod>` equals `2026-10-30T00:00:00.120Z`. A uniform lastmod tells Google nothing and may cause it to ignore the signal for the whole site. Root cause not found in code; needs a DB query. Not changed.
- Only one brand (1 URL) is in `brands.xml` while the feed carries 4 brand values. Not a defect by itself; decide whether brand pages deserve indexing (see `category-brand-and-age-page-audit.csv`).
- Eligibility rules for in/out-of-stock products in the sitemap were not changed or re-derived this run.

## 5. Rendering and content visibility

Important content (H1, descriptions, product cards, JSON-LD) is in the server HTML of the homepage, PDP and category pages (Next 15 App Router, ISR; `X-Nextjs-Prerender: 1`, Vercel). No client-only critical content was found on the pages sampled. Faceted/sorted URLs are blocked in robots and the homepage links two sort URLs (`/products?sort=popular`, `?sort=discount`) which are disallowed — **improvement:** link to clean URLs or add `rel="nofollow"`.

## 6. Reproduction of the supplied tool findings (homepage)

| Supplied finding | Today's evidence | Verdict |
|---|---|---|
| Seobility: ~590 KB HTML | 605,161 bytes uncompressed | Confirmed |
| SEO Site Checkup: 69.24 KB HTML | 67,791 bytes over the wire (gzip) | Confirmed; same page, different measure — the two reports do not conflict |
| ~62 headings | 1 H1 + 7 H2 + 54 H3 = 62 | Confirmed. 47 of 54 H3 are unique; repeats are the same product in several carousels. Semantic fix, not a count target |
| 12 images "missing alt" | 0 images lack the attribute; 12 have `alt=""` (11 product-card images, 1 hotlinked Amazon image) | Tool interprets empty alt as missing. Decorative empty alt is valid; verify each card has a text link. **Not a defect as stated** |
| Generic alt | **38 images `alt="Banner"`** | New verified defect, fixed in code (I-01) |
| Title 45 chars / description 128 chars | Title is 45 chars; description about 128 | Confirmed, within limits. Weak keyword spread is a content decision (H1 is "Premium Toys for Every Age") |
| Internal links with parameters | 2 (`/products?sort=popular`, `?sort=discount`) | Confirmed, minor |
| Hero lazy-loaded | First banner `<img>` has no `loading="lazy"` and a `rel=preload` exists; slides 2+ are lazy | **Incorrect for current production.** Note: no explicit `fetchpriority="high"` on the hero (improvement only, unmeasured) |
| 131 requests | 131 `<script>` tags in HTML (mostly Next flight chunks) | Plausible match; network trace not re-run |
| DOM 3,288 nodes | 2,728 elements in server HTML; remainder added by hydration | Plausible |
| LCP 2.74 s (one tool) vs 5.9 s (our Oct-18 lab) | Not re-measured (see performance report) | Tool-dependent |
| GA / Meta Pixel not detected by some tools | GTM present in HTML; GA4 and Meta Pixel load inside the GTM container, so HTML-only scanners cannot see them | Explained; see analytics report |
| Backlinks 12/38 vs 135/153 | No data source in this run | Hypothesis (I-16) |

## 7. Content and image risks found while crawling

- **I-04** Third-party images hotlinked on blog and collection pages (Google thumbnail CDN, Amazon, Magnific, Shutterstock-style host). Copyright, availability and speed risk.
- **I-07** Stale "Rakhi Toy Sale 2024" page indexed.
- **I-12** All product images, feed images and `og:image` use a `pub-….r2.dev` URL. Cloudflare positions r2.dev as a development URL (rate-limited, no cache/WAF control). A custom domain is the supported production setup.
- 73 occurrences of the word "Bestseller" on the homepage; prior audits already flagged badge semantics. Do not label products "Bestseller" without sales evidence.
