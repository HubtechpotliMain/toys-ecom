# Faceted Navigation Policy

Documents how filter/sort/pagination query parameters are treated for indexing
across `/products` and `/categories/[slug]`, the two pages driven by
`FilterSidebar` (`apps/web/components/products/FilterSidebar.tsx`).

## Parameters in play

`FilterSidebar` reads/writes these query params on both pages it's mounted on:

| Param | Purpose | Applied to actual product query? |
|---|---|---|
| `brand` | filter by brand slug | Yes on both pages |
| `age` | filter by age dimension | Yes on `/categories/[slug]`; **not read at all on `/products`** (see gap below) |
| `minPrice` / `maxPrice` | price range | Yes on `/categories/[slug]`; **not read at all on `/products`** |
| `discount` | discount tier | **Not wired into either page's product query** — UI-only today |
| `inStock` | availability toggle | **Not wired into either page's product query** — UI-only today |
| `sort` | result ordering | Yes on both |
| `q` | text search (on `/products` only) | Yes |
| `category` | category filter (on `/products` only) | Yes |
| `page` | pagination | Yes on both |

**Known non-SEO bug found during this audit**: `age`, `minPrice`, `maxPrice`,
`discount`, and `inStock` are all clickable in the `/products` filter UI, but
`ProductsList`'s query in `apps/web/app/(shop)/products/page.tsx` only reads
`category`, `brand`, `sort`, and `q` — the rest are silently ignored, so
clicking e.g. "Age: 3–5 years" on `/products` changes the URL but not the
results. This is a product-filtering bug, not an SEO issue, and is out of
scope for this pass — flagged here for a follow-up ticket rather than fixed
blind.

## Indexing policy

**`/categories/[slug]`** (`generateMetadata` in that page, via `categoryMeta()`
in `apps/web/lib/seo-engine.ts`):
- No facet param present, page 1: **indexable**, canonical = base category URL.
- No facet param present, page N>1: **indexable**, canonical = **self**
  (`?page=N`) — deeper pages are real distinct content (different products),
  not deduped away.
- Any of `brand` / `age` / `minPrice` / `maxPrice` / `discount` / `inStock`
  present: **noindex, follow** — crawlable so filters stay discoverable and
  pass link equity, but not indexed since they're subsets of the base
  category page rather than distinct content. Canonical still points to the
  base/self URL as a hint, though `noindex` is the operative signal.

**`/products`** (`generateMetadata` in `apps/web/app/(shop)/products/page.tsx`):
- No facet param present, page 1: **indexable**, canonical = `/products`.
- No facet param present, page N>1: **indexable**, canonical = self (`?page=N`).
- Any of `category` / `brand` / `q` / `age` / `minPrice` / `maxPrice` /
  `discount` / `inStock` present: **noindex, follow** — these duplicate the
  dedicated `/categories/[slug]`, `/brands/[slug]`, or `/search` pages.

**`/search`** (`searchMeta()` in `apps/web/lib/seo-engine.ts`): always
**noindex**, regardless of query — internal search results are never
indexed, per Google's own guidance on site-search pages.

## Crawlability vs. indexability

None of the above uses `robots.txt` to block these URLs — `robots.txt`
(`apps/web/app/robots.ts`) only blocks account/checkout/cart/admin/api paths.
Filter URLs stay **crawlable** (so Google can still discover linked products
through them and pass PageRank) but **noindex** (so the thin/duplicate
variant itself doesn't enter the index). Blocking via `robots.txt` instead
would have prevented crawling entirely, which would also block Google from
following links *through* those pages to reach individual products — the
noindex approach used here is the one Google explicitly recommends for this
exact faceted-navigation scenario.

## What's NOT in place (documented for future work)

- No canonical/noindex distinction for combinations of *multiple* facets vs.
  a single facet — any facet at all triggers noindex, which is deliberately
  conservative rather than trying to special-case "one filter might still be
  valuable content."
- No crawl-budget throttling beyond noindex (e.g. no `nofollow` on filter
  links) — filter links are followed so Google can still reach products
  linked only through a filtered view, which matters until the internal
  link graph is verified to reach every product some other way (see the
  internal-linking audit).
