# Test results

## Round 2 (2026-10-31, on the tree released as `8b7fce20` and `e00d7877`)

| Suite | Result |
|---|---|
| API typecheck (`tsc --noEmit`) | **pass** |
| Web typecheck (after `next typegen`) | **pass** |
| ESLint on every file changed in round 2 (web and API) | **pass**, 0 errors |
| API tests (`apps/api: vitest run`) | **125 files passed, 2 skipped; 1,318 tests passed, 12 skipped** (after the last follow-up, `5e95381d`) (skips are the same DB-dependent suites) |
| Web tests (`apps/web: vitest run`) | **47 files, 331 tests passed** |
| Database tests | **9 files; 60 passed, 3 skipped** |
| Web production build (`next build`, live API) | **pass**. `/category-isr/[slug]` and `/[sub]` are ISR (●); `/faq` is static (○). One earlier attempt failed inside `next/font` (font CSS fetch) and passed on retry with no change |
| Migration 0095 on Postgres (PGlite), seeded with the live policy text | **30/30 checks**: every correction applies, admin-written rows untouched, invoice-backfill settings untouched, a second run changes nothing, and a schema without `slug_history` completes with warnings only |
| Migration 0096 on Postgres replaying the live state (0095 already run without `slug_history`) | **7/7**: reproduces the lost redirects, then restores the table and both 301s; rerun idempotent; no redirects invented on a fresh DB |

New tests in round 2:

| File | Tests | Proves |
|---|---|---|
| `apps/web/lib/__tests__/middleware-category-isr.test.ts` | 12 | query-less category/subcategory URLs rewrite to the ISR route; filter, sort and page params stay dynamic; click IDs and `_rsc` ignored; legacy `?subcategory=` still 308s first; `/category-isr/*` 404; guest cookie still set |
| `apps/web/components/security/CookieConsentBanner.test.tsx` | 4 | notice appears only after the delay, is not a dialog and sits below z-sticky; never shows once decided; Settings and the footer open the panel; "Essential only" grants nothing |
| `apps/web/lib/__tests__/faq-page.test.ts` | 4 | every question and answer in the server HTML; category order; FAQPage JSON-LD equals the rendered list; API failure throws (ISR keeps the last good page) |
| `apps/api/test/honest-badges.spec.ts` | 6 | Genuine Product needs partner brand or licence; BIS needs a number; Bestseller from 30-day orders, cached, no badge on query failure |
| `apps/api/test/google-product-taxonomy.spec.ts` | 4 | all 15 live categories mapped; only taxonomy-verified paths; the two invalid values gone |
| `apps/api/test/storefront-revalidate.spec.ts` | 7 | one revalidation per tag with the secret in a header; uses WEB_APP_URL; skipped without a secret; never throws; taxonomy writes and boot revalidate; nothing under test |
| `apps/api/test/seo-redirect-resilience.spec.ts` | 4 | resolver returns null instead of throwing when the slug-history lookup fails; redirect rows still win; history still resolves; boot creates `slug_history` |

## Round 1 (final run, 2026-10-30 ~23:30 IST, working tree with all session changes)

| Suite | Command | Result |
|---|---|---|
| API typecheck | `apps/api: npx tsc --noEmit -p tsconfig.json` | **pass** (exit 0) |
| Web typecheck | `apps/web: npx tsc --noEmit` | **pass** (exit 0). An earlier run failed only on stale `.next/types` for the moved explore route; the production build regenerated them. |
| API ESLint (changed files) | `npx eslint` on 8 changed or new files | **pass**: 0 errors, 2 warnings (pre-existing unused `eslint-disable` comments in `config.service.ts` lines 206 and 237, not touched) |
| Web ESLint (changed files) | `npx eslint` on 14 changed or new files | **pass**: 0 errors, 0 warnings |
| API tests | `apps/api: npx vitest run` | **121 files passed, 2 skipped; 1,297 tests passed, 12 skipped** (skips are DB-dependent suites, pre-existing) |
| Web tests | `apps/web: npx vitest run` | **44 files, 311 tests passed** |
| Database tests | `database: npx vitest run` | **9 files; 60 passed, 3 skipped** (need a database) |
| Web production build | `next build` with the live API URL | **pass**: compiled, linted, type-checked, 65 static pages |

## New or changed tests this session

| Test file | Tests | Proves |
|---|---|---|
| `apps/api/test/invoice-identity.spec.ts` | 12 | New prepaid and COD invoices print Matosia Infotech / 07EPFPK1839K1ZL / the registered address, and never TECHPOTLI, **while the settings rows still hold TECHPOTLI**. The stored row matches the PDF. Downloads return the stored bytes. A historical invoice is never relabelled. A legacy re-render keeps TECHPOTLI. Credit notes follow the original invoice's supplier. The fail-closed guard works. The boot DDL never replays the backfill. |
| ↳ mutation check | — | Reverting the renderer to read the settings rows **failed 3 tests** (intended), then the file was restored |
| `apps/api/test/throttle-tracker.spec.ts` | +4 | render key exempts only matching-key catalogue GETs; never POST (OTP) or `/admin`; nothing when unconfigured |
| `apps/api/test/brand-slug-trim.spec.ts` | 2 | brand slug trimmed on update; old slug recorded for redirect |
| `apps/web/lib/__tests__/route-gates.test.ts` | 12 (5 new) | only an API 404 → notFound; 429, 503 and network errors rethrow; explore type and slug gate |
| `apps/web/lib/__tests__/api-client-render-key.test.ts` | 4 | key sent on server GETs only; never on writes or from a browser; absent when unset |
| `apps/web/lib/__tests__/business-identity-jsonld.test.ts` | 3 | OnlineStore `legalName` and `taxID` equal `BusinessIdentity`; no TECHPOTLI; address in step |
| `apps/web/components/layout/SkipLink.test.tsx` | 3 | target `#main-content`; hidden until `:focus-visible`; no plain `:focus` reveal |

Existing suites covering requested areas (all passing): `checkout-charges.spec.ts` (the six ₹99–₹500 prepaid and COD scenarios through `CartService.buildTotals`, COD fee on the invoice and courier), `business-identity.spec.ts`, `invoice-storage.spec.ts`, `consent-analytics.test.ts` (consent gating, purchase deduplication).

## Rendered verification (local production build against the live API)

| Check | Googlebot UA | Chrome UA |
|---|---|---|
| `/explore/occasion/not-real-zz9` | 404 | 404 |
| `/explore/not-real-type/x` | 404 | 404 |
| `/explore/occasion/birthday-gifts`, `/explore/budget/under-299` | 200 | 200 |
| `/products/not-real-zz9` / valid product | 404 / 200 | 404 / 200 |
| `/categories/not-real-zz9` / `/categories/musical-toy` | 404 / 200 | 404 / 200 |
| `/brands/khilona-junction` | 404 (data defect: slug has a trailing space; needs the admin re-save) | 404 |

Skip link (built-in browser): hidden on load (1×1, clipped); first Tab reveals it at (16,16), 170×36, `rgb(255,213,0)` on `rgb(17,24,39)`; Enter moves focus to `main#main-content`; programmatic focus does not reveal it.

## Not tested

Live checkout, payment, OTP, a real new invoice, admin invoice download in production, Merchant Center, GA4 after consent. Each would create real orders, SMS, analytics hits or needs account access.
