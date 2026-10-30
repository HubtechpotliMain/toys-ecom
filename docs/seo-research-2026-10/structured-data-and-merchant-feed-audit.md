# Structured data and Merchant feed audit — 2026-10-30

Source: rendered production HTML for `/` and one PDP, plus `/feed/google-merchant.xml` and all 462 PDPs by regex. Not validated in Google's Rich Results Test (no tool access); see limits.

## Rendered JSON-LD

| Page | Types found |
|---|---|
| Homepage | `OnlineStore` (with `ImageObject`, `PostalAddress`, `ContactPoint`), `WebSite` + `SearchAction` |
| PDP (sample) | `OnlineStore`, `WebSite`, `Product` (+`Brand`, `PeopleAudience`, `QuantitativeValue`), `Offer`, `MerchantReturnPolicy`, `FAQPage`, `BreadcrumbList` |
| All 462 PDPs | `Product` 462, `Offer` 462, `BreadcrumbList` 462, `FAQPage` 454 |

Observations
- `AggregateRating` / `Review` are absent. Correct unless there are authentic visible reviews. **Do not add.**
- `FAQPage` on 454 PDPs: Google restricts FAQ rich results to well-known government/health sites, so no rich result is expected (I-13). Keep only if the questions are visible and unique per product.
- `SearchAction` on `WebSite` points at `/search`, which robots disallows. Google no longer shows the sitelinks search box, so this is harmless but unused (low priority).
- Not verified this run: that the `Offer.price` / `availability` in JSON-LD equal the visible price and the feed value for each product. Prior audit (`../seo-audit-2026-10/catalog-audit.csv`, 2026-10-18) tested price and availability parity for the catalogue as it was then. **Needs re-run against the 462-item catalogue.**

## Merchant feed (`/feed/google-merchant.xml`)

| Check | Result |
|---|---|
| Items | 462 (= sitemap 462) |
| `g:availability`, `g:condition`, `g:identifier_exists` | 462 each |
| `g:brand` | 295 present: "Khilona Junction" 292, "mamma mia" 1, "Fibtech-tpmi" 1, "Aiko" 1; 167 items have no brand value |
| `g:gtin`, `g:mpn` | 0 / 0 — nothing fabricated (good) |
| `g:shipping` | 0 — relies on Merchant Center account-level settings, which cannot be inspected here |
| `g:item_group_id` | 0 |
| Image URLs | `pub-….r2.dev/uploads/….webp` (I-12) |
| Failure behaviour | Sitemap code rethrows API errors at runtime; feed handler not re-read this run |

Brand: with `identifier_exists` and no GTIN, Merchant Center expects a brand + MPN or `identifier_exists=no`. If the goods are not Khilona Junction's own label, advertising the store as brand risks disapproval (owner decision, I-05).

## Not verified (needs access)
Merchant Center diagnostics, Rich Results Test, Search Console "Products" enhancement report.
