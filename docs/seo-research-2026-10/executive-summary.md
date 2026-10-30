# Khilona Junction — SEO research, audit and implementation: executive summary

Date: 2026-10-30. Site: https://www.khilonajunction.com. Status: **audit complete for what is verifiable without Search Console / Merchant Center / PSI / backlink-tool access; several deliverables are provisional or blocked (marked).**

## Headline
The technical foundation is sound: all 579 sitemap URLs return 200 with matching canonicals, one H1, unique titles/descriptions, no noindex pages in the sitemap, and the product sitemap (462) equals the Merchant feed (462). The supplied SEO-checker scores are mostly explained by how each tool measures, not by crawl or indexing failures. The material problems are data and content hygiene, a few status-code and sitemap-signal defects, and unmeasured performance and consent state.

## Most serious verified defects
1. **I-04 Hotlinked third-party images** on blog, collection and category pages (Google thumbnail CDN, Amazon, stock sites). Rights, stability and speed risk. Owner content decision.
2. **I-05 Brand data**: 292 of 462 feed items declare brand "Khilona Junction"; none has GTIN/MPN/shipping/item_group_id. Merchant disapproval risk; owner must confirm private label.
3. **I-02 Product sitemap `lastmod` is identical on all 462 URLs** (generation time) — signal is meaningless. Cause not yet found.
4. **I-03 `/collections/<unknown>` and `/brands/<unknown>` return 200** (soft 404) — brands fixed locally by the owner but undeployed.
5. **I-01 38 homepage banner images with `alt="Banner"`** — fixed in code, not deployed.
6. **I-12 All product, feed and OG images are served from an `r2.dev` development URL.**

## Fixed in code (uncommitted, undeployed)
`apps/web/components/banners/BannerCard.tsx` now derives banner alt text from real copy instead of the word "Banner" (+ unit test). Nothing committed, pushed or deployed.

## Researched, not changed
Everything else (see `prioritized-issue-register.csv`): lastmod cause, collections 404 move, feed identifiers, Rakhi 2024 page, long titles, apex redirect chain, performance, consent/analytics, backlinks, keyword volumes.

## Tests
Web vitest: 41 files, 296 tests passed. `tsc --noEmit` exit 0. Production `next build` was **not** run. Details: `verification-and-test-results.md`.

## Performance
No new measurement (PSI quota, no key). No before/after exists. Oct-18 lab numbers (home LCP 5.9 s, TBT 5.3 s) are carried forward and flagged as possibly stale.

## Live vs local
Live production was probed read-only (HTTP fetch of every sitemap URL, robots, feed, redirects, unknown-URL statuses). The code fix was tested locally only.

## Needs you
Deploy approval for I-01 and the owner's brands move; brand/private-label decision; image-rights review; Search Console, Merchant Center, GA4 and a PageSpeed API key (or exports); approval to unpublish the Rakhi 2024 page; approval for an R2 custom media domain.

## Five highest-priority next actions
1. Replace hotlinked third-party images with owned/licensed ones (I-04).
2. Decide brand ownership and collect real GTIN/MPN where they exist; fix feed brand values (I-05, I-06).
3. Find why every product `updatedAt` is identical and fix the sitemap `lastmod` source (I-02).
4. Capture real Core Web Vitals (Search Console/CrUX/PSI with key) and a consent-aware GTM network trace before any performance or analytics change (I-10, I-11).
5. Deploy the pending small fixes (banner alt, brands 404) and give collections the same 404 treatment (I-01, I-03).

## Files
All in `docs/seo-research-2026-10/`. Provisional: competitor-gap-analysis.md, india-keyword-research.csv, keyword-to-url-map.csv, product-seo-audit.csv (2026-10-18 data, 457 products), performance report. Blocked: backlink-quality-and-digital-pr.md (no data).

## Remaining uncertainty
Indexation counts, rankings, backlinks, CWV field data, consent behaviour in production and whether the consent-bootstrap branch is deployed are all unverified.
