# SEO Test Report

**Updated:** 24 Nov 2026, phase 2 · **Code under test:** `claude/seo-mission-nov24` at `4087adc6` · Windows, Node 22, in the isolated worktree.

The phase 1 report (live-site checks after the 02:20 UTC deploy) is `2026-11-24-mission/SEO_TEST_REPORT.md`.

## 1. Automated suites

| App | Command | Result |
|---|---|---|
| Storefront | `vitest run` | **379 passed**, 52 files, 0 failed |
| API | `vitest run` | **1,468 passed**, 12 skipped, 137 files, 0 failed |
| Admin | `vitest run` | **335 passed**. Six files report "no test suite": they are written for the `tsx --test` runner that `pnpm test:unit` uses for them, not for vitest |

Two existing storefront tests asserted the old relative pagination links (`?`, `?page=3`). They failed after the change, as they should, and were updated to the new links (`/categories/cars`, `/categories/cars?page=3`).

## 2. Type checks, lint, builds

| Check | Result |
|---|---|
| `tsc --noEmit`: storefront, API, admin | Clean |
| ESLint on every file added or changed | Clean |
| API `nest build` | Succeeds |
| Storefront `next build` (production) | **Succeeds.** `/policies/[slug]` now builds as a cached route; `/categories/[slug]`, `/products/[slug]`, `/sitemaps/[name]` remain cached; `/category-filtered/*` remains on-demand |
| Admin `next build` (production) | Compiled successfully; the lint-and-types stage was still running when this report was written. **Confirm before deploying** (`pnpm --filter @toy-ecom/admin build`) |
| Repository-wide lint (`CI` workflow) | **Fails**, on 17 errors in files this work did not touch. It has failed on every `main` push since 31 Oct |

## 3. API wiring

Unit tests do not prove a NestJS app starts. The compiled API was booted with dummy settings (a database address nothing listens on, no Redis, no provider keys) and each new service was requested from the container.

Result: boot completed; `SeoHealthService`, `ProductSeoScoreService`, `SeoJobsService`, `ClaudeAltTextService`, `ClaudeAltTextReviewService`, `ClaudeAutomationService`, `CatalogCacheService` all resolved. The only errors logged were the expected ones from having no database and no AI provider.

## 4. New SQL

No production database is reachable from this session. The new raw SQL was run against an in-memory Postgres (PGlite) with tables shaped like the Drizzle schema and a few seeded rows, through the compiled services.

| Path | Result |
|---|---|
| Product quality query (7 CTEs) | Ran. A placeholder brand, a description shared by two products and a shared meta title were each flagged; recorded GTIN, weight, dimensions and manufacturer passed |
| Alt-text backlog and plan | Ran. The image that already had alt text was excluded |
| Draft writing | 2 written; the image with existing alt text refused; a second draft for the same image refused |
| Review, flagged filter | Ran |
| Bulk approve | The clean draft approved; the medium-confidence one skipped |
| Approve writes `media_assets.alt_text` | Confirmed by reading the row back |
| Rollback | Restored the empty value |
| Reject | Ran |
| Storefront refresh on approve and rollback | Called twice, as expected |
| Auto-draft decision query | Drafted the product with an image; skipped the one without |
| Health: page sample query, Claude spend | Ran |

**What this does not prove:** that production's schema matches the Drizzle schema. This database has drifted before. The first real run of each query is post-deploy checks 7 to 9 in DEPLOYMENT_CHECKLIST.md. A failing query produces an error on that admin screen, not a broken site.

## 5. Behaviour on a local production build

`next start` on the production build, reading the live read-only catalogue API.

| Check | Result |
|---|---|
| Single-variant product | Plain `Product`, price 493.00, struck-through price present, 8 related links |
| Remote-control drift car (4 variants) | `ProductGroup`, varies by colour, 3 variants listed (the wizard's bare placeholder variant is left out), each with its own SKU, price, stock, image and `?variant=` link |
| Cricket ball (3 variants) | `ProductGroup`; Red ₹540 with MRP ₹699, White ₹550 with MRP ₹709: per-variant prices are carried correctly |
| LED spinner ball (7 variants) | `ProductGroup`, 6 colour variants |
| GTIN on variants | Absent, correctly: none is recorded and none is invented |
| `/categories/remote-control-rc` | 4 buying-guide links |
| `/categories/musical-toy` | 1 |
| `/categories/diecast` (nothing mapped) and a subcategory | 0, no empty block |
| Category page 2 | "previous" links to the clean category URL; "next" to `?page=3` |
| `/policies/shipping-policy` | MISS then HIT (351 ms, then 68 ms) |
| Unknown policy | 404 |
| The 14 mapped blog slugs and 8 category slugs | All exist on the live site |

## 6. Unit tests added in phase 2

| File | Tests | Protects |
|---|---|---|
| `apps/web/lib/__tests__/seo-mission-phase2.test.ts` | 9 | Variant grouping and fallbacks; per-variant offers; no inherited GTIN; guides only for published posts; page-1 links |
| `apps/api/test/seo-health-and-quality.spec.ts` | 14 | Issue rules and severities; grouping; sitemap and feed drift; alert only on new critical or high issues; HTML reading; robots parsing; score sums to 100; placeholder brand; no credit for length; bot filter |
| `apps/api/test/claude-alt-text-and-auto-draft.spec.ts` | 14 | Alt-text checks (length, duplicates, unseeable claims, mismatched photos); clean-draft rule; auto-draft policy; scheduling off by default and keyed per product |
| `apps/api/test/google-seo-rules.spec.ts` | 7 | Key-file parsing; a signed assertion that verifies and is read-only; row mapping; opportunity rules; date windows |

## 7. Not tested

| Item | Why |
|---|---|
| A real photo through Claude vision | No API access from this session. The 8-product sample is the test, and it costs about $0.15 |
| Any Google API call | No credentials |
| The health job fetching the live site | It runs on the worker after deploy; its rules and HTML reader are unit-tested |
| The alert actually arriving | Needs the deployed worker and an alert channel |
| The `?variant=` preselect in a browser | The hook change is small and type-checked; not opened in a browser |
| The three new admin screens in a browser | Type-checked, linted and compiled; not opened. They need an admin sign-in |
| Google Rich Results Test on `ProductGroup` | Needs a deployed URL |
| Cloudflare Workers runtime | Verified on `next start`; phase 1 showed the two behave the same for caching |
| Playwright end-to-end suites | Not run |
| Checkout, cart, orders, sign-in | Not touched by this branch; their existing tests pass |
| Security review of the commits | The automatic review timed out on the phase 1 commit and on the push. Nothing in phase 2 has been through it |
