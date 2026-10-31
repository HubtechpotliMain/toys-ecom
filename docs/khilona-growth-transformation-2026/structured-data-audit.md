# Structured data audit (live 2026-10-30)

Source: JSON-LD parsed from all 601 crawled sitemap URLs (`crawl-indexability-audit.csv`, `structured_data` column) and a field-level read of a live product page. 0 blocks failed to parse.

| Template | Types present | Verdict |
|---|---|---|
| Every page | `OnlineStore` (`@id …/#organization`), `WebSite` (with `SearchAction`) | Good |
| Product (386 rendered) | `Product` + `Offer` + `MerchantReturnPolicy`, `BreadcrumbList`, `FAQPage` (381) | Good. See gaps |
| Category / subcategory (62), collection (4), brand (1) | `CollectionPage`, `BreadcrumbList` | Good |
| Explore (19) | `CollectionPage`, `BreadcrumbList`, `FAQPage` | Good. FAQ rich results are now limited to authoritative government/health sites, so expect no FAQ rich result. Keep the markup only because the visible FAQs are useful to shoppers. |
| Blog (15) | `BlogPosting`, `BreadcrumbList` | Author is the organisation, not a named person. See `eeat-audit.md` |

## OnlineStore (organisation identity)

Live values: `name` Khilona Junction · `legalName` **Matosia Infotech** · address C-52A, LGF, Kalkaji, New Delhi 110019, Delhi, IN · telephone +91 94303 96688 · email `care@khilonaJunction.in` · customer-service `contactPoint` (English, Hindi).

Changes this session:
- Added `taxID` = GSTIN `07EPFPK1839K1ZL`, read from `BusinessIdentity` via `COMPANY.gstin` (`apps/web/lib/json-ld.ts`).
- New test `apps/web/lib/__tests__/business-identity-jsonld.test.ts` (3 tests). It fails if the JSON-LD legal name or GSTIN drifts from the invoice identity, if it ever mentions TECHPOTLI or 07AAMCT2923C1Z9, or if the structured address stops matching the registered address.

Remaining:
- `sameAs` is empty because `NEXT_PUBLIC_SOCIAL_PROFILES` is unset in production. Add the real Instagram, Facebook and YouTube URLs. Never add profiles that don't exist.
- The structured address is typed out a second time in `json-ld.ts` rather than derived. It matches today, and the new test catches drift. Moving structured address parts into `BusinessIdentity` is a small follow-up.
- The email domain is `khilonaJunction.in` while the site is `.com`. Confirm the mailbox exists and is monitored, or switch to a `.com` address everywhere at once.

## Product / Offer gaps

| Property | State | Recommendation |
|---|---|---|
| `brand` | omitted for Generic; "Khilona Junction" for 292 | Same decision as the Merchant feed: true manufacturer or omit |
| `gtin` / `mpn` | absent (no data) | add only real identifiers |
| `aggregateRating` / `review` | absent (0 reviews) | Correct. Do not add until real reviews exist |
| `offers.shippingDetails` | absent | optional. The Search Console "shipping settings" or Merchant Center route is simpler for a threshold rule (₹49 below ₹300) |
| `offers.hasMerchantReturnPolicy` | 7 days, free return, by mail | **Verify against the live Refund Policy wording** (it states a 7-day window; "free return" must be true for every return reason, or the markup must change) |
| `audience` / age | present when age data exists | 158 products lack age data |
| Images | 1 URL per product | fine; more gallery images would help |
