# Khilona Junction: executive summary (2026-10-30)

Production is **unchanged**. Everything fixed in this session is local, tested, and waiting for deployment approval (`deployment-checklist.md`).

## The ten most important verified problems

1. **One in five product pages briefly turned into "Product Not Found" for search engines.** After a burst of crawling, 97 of 483 live products were served as `noindex` "not found" pages with HTTP 200, cached by the CDN until someone revisited them. The products themselves were fine. *Fixed in code; deploy needed.*
2. **The TECHPOTLI invoice the owner saw is, on every code path, a document issued before the new build went live** (22:19:56 IST, 30 Oct). Invoices are generated once at order confirmation and stored, and downloads return the stored file. No path in the live build prints TECHPOTLI on a new invoice. The specific invoice still needs the 2-minute check. *Guard and regression tests added.*
3. **Privacy and Cancellation policy pages still name TECHPOTLI**, contradicting the contact page, footer, JSON-LD and invoices. *Needs approved wording.*
4. **The brand used by 292 products is broken.** Its slug has a trailing space, so `/brands/khilona-junction` is a 404 and the brand is missing from the sitemap. *Code fix plus a one-click admin re-save.*
5. **Catalogue claims need a truth pass:** "Khilona Junction" is the brand on 292 items, many named after third-party marques or characters. A "Barbie Dolls" category holds generic dolls. "Genuine Product" shows on every product, and "Bestseller" on 91 products (the same 91 as "featured").
6. **Analytics now see almost no one.** Since the first-visit prompt was removed, visitors default to essential-only, so GA4, Ads and Meta get near-zero data. Compliant, but blind. *Owner decision.*
7. **Unknown `/explore/...` URLs returned 200 (soft 404).** *Fixed in code and verified on a production build.*
8. **Compliance data is empty catalogue-wide:** 0 BIS numbers, 467 products without manufacturer or importer, 470 with country of origin "IN" (unverified).
9. **The Shipping Policy does not state the ₹49 / ₹300 / ₹10 COD rules.** The rules themselves are correct and consistent in the code, cart, PDP, invoice and API.
10. **No brand presence in search.** Neither the brand name nor the domain returns any result about the store, and no backlinks or mentions were discoverable.

## What was fixed (locally, with tests)

- Product, brand and explore pages no longer convert transient API errors into cached "not found" pages. An opt-in `STOREFRONT_RENDER_KEY` stops the API throttling the storefront's own server renders, and never applies to OTP or admin routes.
- Real 404s for unknown explore pages (route moved under its own gate; URLs unchanged).
- New invoices cannot be issued under a retired identity. The snapshot column is guaranteed at boot. 12 invoice tests render real PDFs and check the printed seller.
- Skip link restored, keyboard-only. Verified in the browser.
- GSTIN added to the organisation structured data, tested against the invoice identity source.
- Brand slugs are trimmed on save.

## What remains broken or unverified

Policy wording; brand-field and trademark decisions; the consent choice; empty compliance data; 158 products without age data and 1,978 images without alt text; `google_product_category` on only 47 items; Merchant Center shipping and returns settings (no access); a second Railway worker (unverified); field Core Web Vitals (no data source); live checkout (not exercised, to avoid real orders).

## Performance (lab, live, mobile slow-4G, 4× CPU)

LCP: home 3.19 s, product 2.62 s, category 3.12 s, explore 2.39 s. CLS 0 everywhere. No performance code was changed, so there is no before/after claim. The hero image is already preloaded and not lazy; the earlier report of a lazy hero no longer applies. Biggest lever: 155–171 KB of fonts on every page.

## Owner decisions needed

1. Approve deployment, and set `STOREFRONT_RENDER_KEY` on Vercel and Railway.
2. Policy wording (entity name; delivery and COD charges).
3. Consent mode: A (as now), B (compact non-blocking bar, recommended), or C (not recommended).
4. Brand and licensing for the 292 "Khilona Junction"-branded items and the 33 trademark-named products; rename "Barbie Dolls".
5. Badge rules for "Genuine Product" and "Bestseller".
6. CA guidance on invoice cut-over for orders placed before, but invoiced after, the identity change.

## Five highest-impact next actions

1. Deploy, set the render key, and re-crawl to confirm 0 "not found" product pages.
2. Verify Search Console and Bing; submit the sitemap; get the first real impressions, coverage and links data.
3. Publish corrected policy pages (entity name, explicit delivery and COD charges).
4. Catalogue truth pass on brand fields and trademarks, then compliance and age data for the top 3 categories.
5. Choose the consent mode so revenue and funnel measurement resume.

## Reports

All in `docs/khilona-growth-transformation-2026/`. Start with `invoice-identity-root-cause.md`, `complete-technical-seo-audit.md`, `issue-priority-register.csv` and `deployment-checklist.md`.
