# SEO Implementation Report

> **Deployed 24 Nov 2026.** Phase 2 (`503fa960`) was approved and pushed to `main` on both repositories at 03:25 UTC. The storefront and admin went live within minutes; the API went live at 04:46 UTC after the Railway deployment stalled for about 80 minutes and was restarted from the dashboard. Verified live afterwards: API health reports `503fa960`; the view beacon answers 204; the new admin routes exist and require sign-in (401 without); variant markup, buying guides, policy caching and pagination links are correct. Items below marked "Implemented but not deployed" are now deployed; the ones that need an admin sign-in (the four new admin screens, the first real run of the quality and alt-text queries, the daily health run) are deployed but not yet verified.

**Updated:** 24 Nov 2026 · **Phase 1:** live on `main` at `5a7a0f82` since 24 Nov 02:20 UTC · **Phase 2:** three commits on `claude/seo-mission-nov24`, not pushed, not deployed.

No production data was changed in either phase. No database migration was written. No Claude API call was made.

## Phase 1 (live)

Detail and before/after measurements: `2026-11-24-mission/SEO_IMPLEMENTATION_REPORT.md`. Verified on the live site after deploy:

| Change | Live check |
|---|---|
| Category and subcategory pages cached at their public path | `x-nextjs-cache: HIT`, about 190 ms; filtered and paginated views still render on demand with unchanged canonicals |
| Child sitemaps cached | `categories.xml` 15 s on first request, about 200 ms after |
| Related links in product page HTML | 8 product links, 2 listing links |
| Offer markup: struck-through MRP, free shipping where true, no free-returns claim | Present in live HTML |
| Merchant feed: sale price and extra images | 749 items, 748 sale prices, 2,248 extra images |
| Transient API errors no longer cached as "not found" on blog, CMS and policy pages | 404s still correct for unknown URLs |
| Storefront refresh on product edit | Deployed; needs a matching `REVALIDATE_SECRET` to take effect |
| Admin SEO page: catalogue-fact findings, Claude status | Deployed; not looked at (needs an admin sign-in) |

## Phase 2 (on branch)

### Commit `8b757f78`: health, quality, variants, views

| Feature | Files | API or route | Tests |
|---|---|---|---|
| Daily SEO health job | `apps/api/src/modules/seo/health/seo-health.rules.ts`, `seo-health.service.ts`; `seo-jobs.service.ts`; `seo.module.ts` | `GET /v1/admin/seo/health`, `POST /v1/admin/seo/health/run` | `test/seo-health-and-quality.spec.ts` (9) |
| Product quality score | `apps/api/src/modules/seo/quality/product-seo-score.ts`, `product-seo-score.service.ts` | `GET /v1/admin/seo/product-quality?band=&missing=&q=&page=` | same file (4) |
| Admin tabs: Daily health, Product quality | `apps/admin/components/seo/health-panel.tsx`, `product-quality-panel.tsx`; `app/(dashboard)/seo/page.tsx` | Admin `/seo` | Type check, lint |
| `ProductGroup` markup and `?variant=` | `apps/web/lib/seo/product-group.ts`; product page; `useVariantSelection.ts` | Product pages | `lib/__tests__/seo-mission-phase2.test.ts` (5) |
| Product views from the browser | `catalog.controller.ts`, `catalog.service.ts`, `common/utils/is-likely-bot.ts`; `apps/web/components/search/RecentlyViewedTracker.tsx`, `lib/api.ts` | `POST /v1/products/:slug/view` (204) | Bot filter (1) |
| Buying guides on category pages | `apps/web/lib/seo/category-guides.ts`, `CategorySeoFooter.tsx` | Category pages | (2) |
| Clean page-1 links | `apps/web/lib/plp-pagination.ts`, `ProductListingLoadMore.tsx` | Listings | (2) plus two updated existing tests |
| Policy pages cached | `apps/web/app/(content)/policies/[slug]/page.tsx` | `/policies/*` | Build |

### Commit `ecfd0c1a`: Claude automation

| Feature | Files | API | Tests |
|---|---|---|---|
| Alt text by Claude vision | `apps/api/src/modules/ai/claude/alt-text.task.ts`, `claude-alt-text.service.ts`, `claude-alt-text-review.service.ts`, `claude-alt-text.controller.ts` | `/v1/admin/ai/claude/alt-text/` `backlog`, `plan`, `sample`, `batches`, `batches/:id/refresh`, `collect`, `review`, `drafts/:id/approve`, `drafts/approve-clean`, `drafts/:id/reject`, `drafts/:id/rollback` | `test/claude-alt-text-and-auto-draft.spec.ts` (7) and the SQL check |
| Batches collected automatically | `claude-automation.service.ts` | Job `claude:collect-batches` | SQL check |
| Automatic drafting for new products | `common/claude-auto-draft.ts`, `claude-automation.service.ts`, `catalog-cache.service.ts`, `config/env.schema.ts` | Job `claude:auto-draft`; `AI_CLAUDE_AUTO_DRAFT`, `AI_CLAUDE_AUTO_DRAFT_DAILY_LIMIT` | (7) |
| Spend reservation covers alt-text batches | `claude.repository.ts` | — | Existing budget tests still pass |

### Commit `4087adc6`: Google data and admin screens

| Feature | Files | API | Tests |
|---|---|---|---|
| Search Console, GA4, PageSpeed | `apps/api/src/modules/seo/google/google-seo.rules.ts`, `google-seo.service.ts` | `GET /v1/admin/seo/google`, `POST /v1/admin/seo/google/sync`; job `seo:google-weekly` | `test/google-seo-rules.spec.ts` (7). **Never run against Google** |
| Admin: Image alt text page | `apps/admin/app/(dashboard)/ai/alt-text/page.tsx`, `lib/api/claude.ts`, `lib/navigation.ts` | Admin `/ai/alt-text` | Type check, lint, build |
| Admin: Google data tab | `apps/admin/components/seo/google-panel.tsx` | Admin `/seo` | Type check, lint, build |

### Database changes

None. Phase 2 reuses three existing tables:

| Table | New use |
|---|---|
| `dashboard_snapshots` | One row a day with `metric_key = 'seo.health_score'`; one a week with `seo.google_weekly_clicks`. The snapshot is in `metadata` |
| `ai_generated_content` | Alt-text drafts: `entity_type = 'media_asset'`, `content_type = 'alt_text'`, JSON content |
| `ai_jobs` | Alt-text batches: `job_type = 'claude_alt_text_batch'` |

### New environment variables (all optional)

`AI_CLAUDE_AUTO_DRAFT`, `AI_CLAUDE_AUTO_DRAFT_DAILY_LIMIT`, `GOOGLE_SERVICE_ACCOUNT_JSON`, `GSC_SITE_URL`, `GA4_PROPERTY_ID`, `PAGESPEED_API_KEY`.

## Corrections made along the way

- The first version of the quality query joined `product_compliance` directly; a product with two compliance rows would have been counted twice. It now aggregates first.
- The Google row mapper crashed on a null row. A unit test caught it before commit.
- My first plan put the Claude jobs on the `ai` queue. That queue's worker treats every job as an AI-job record, so they would have been mishandled. They run on the `seo` queue instead.
- The alt-text service was one 588-line file; split into generation and review to stay under the project's 500-line limit.

## What was not implemented

Listed with reasons in SEO_REMAINING_TASKS.md §3. The largest: version snapshots and field locks for product content; gallery images in the sitemap; category and brand copy generation; Merchant Center API; a full crawl; social publishing.
