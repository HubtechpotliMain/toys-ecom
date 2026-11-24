# Deployment Checklist: SEO phase 2

> **Deployed 24 Nov 2026.** Phase 2 (`503fa960`) was approved and pushed to `main` on both repositories at 03:25 UTC. The storefront and admin went live within minutes; the API went live at 04:46 UTC after the Railway deployment stalled for about 80 minutes and was restarted from the dashboard. Verified live afterwards: API health reports `503fa960`; the view beacon answers 204; the new admin routes exist and require sign-in (401 without); variant markup, buying guides, policy caching and pagination links are correct. Items below marked "Implemented but not deployed" are now deployed; the ones that need an admin sign-in (the four new admin screens, the first real run of the quality and alt-text queries, the daily health run) are deployed but not yet verified.

**Branch:** `claude/seo-mission-nov24` · **Base:** `main` at `5a7a0f82` (deployed 24 Nov 2026) · **Not pushed, not deployed. Needs your approval.**

## 1. What ships

Three code commits and one documentation commit on top of the deployed code. `git log --oneline 5a7a0f82..claude/seo-mission-nov24`.

| Area | Change | Runs without any new setting? |
|---|---|---|
| Storefront | `ProductGroup` markup and `?variant=` preselect; buying-guide links on categories; clean page-1 links; policy pages cached; product-view beacon | Yes |
| API | View beacon endpoint; anonymous product reads stop counting as views; daily SEO health job; product quality score; alt-text service; batch collector; Google reporting | Yes. Claude and Google features stay idle until configured |
| Admin | SEO tabs: Daily health, Product quality, Google data. New page: Image alt text | Yes |

## 2. Before deploying

| Check | Result on 24 Nov |
|---|---|
| Working tree clean, all work committed | Yes |
| Database migration | **None.** Snapshots use the existing `dashboard_snapshots` table; drafts use `ai_generated_content`; jobs use `ai_jobs` |
| New required environment variable | **None.** Every new variable is optional |
| Secrets in the diff | None. The Google key and Claude key are read from the environment only |
| Tests | Storefront 379, API 1,468, admin 335: all pass |
| Type checks | Clean in all three apps |
| Lint on changed files | Clean |
| API dependency wiring | Booted from the compiled build with dummy settings; all new services resolve |
| New SQL | Run against an in-memory Postgres shaped like the schema. **Not run against production** |
| Production builds | See SEO_TEST_REPORT.md §2 |

## 3. Behaviour changes to expect

1. **Product view counts will drop.** Until now every server render of a product page and every Merchant feed refresh counted as a view. From this deploy a view is counted when a browser opens the page. "Trending" and view-sorted lists will reflect shoppers, so the numbers start lower. This is the fix, not a fault.
2. **A daily SEO health run** starts on the worker. It fetches 14 pages, robots.txt, the sitemap and the feed, one request every two seconds. The first run has nothing to compare with and sends no alert.
3. **Product pages with colour or size variants** emit `ProductGroup` instead of `Product`.

## 4. Commands (run only after approval)

Both remotes point at the same history today (`origin` = hubtechpotli/Toy-Junction, `toys-ecom` = HubtechpotliMain/toys-ecom).

```powershell
git -C "C:\Toy E com\.claude\worktrees\seo-mission-nov24" fetch --all
```

```powershell
git -C "C:\Toy E com\.claude\worktrees\seo-mission-nov24" push origin claude/seo-mission-nov24:main
```

```powershell
git -C "C:\Toy E com\.claude\worktrees\seo-mission-nov24" push toys-ecom claude/seo-mission-nov24:main
```

If `main` has moved since `5a7a0f82`, the push is refused. Merge `main` into the branch first, re-run the tests, then push.

The push starts the Cloudflare builds for the storefront and admin and restarts the API and worker on Railway.

## 5. After deploying

| # | Check | Expected |
|---|---|---|
| 1 | `https://api.khilonajunction.com/v1/health` | `version` is the new commit; all services healthy |
| 2 | A category page, requested three times | `x-nextjs-cache: HIT` by the third |
| 3 | A product page with variants: view source | One `ProductGroup` block with `hasVariant` |
| 4 | That page with `?variant=<sku>` in a browser | That variant is selected |
| 5 | A category with mapped guides (for example `/categories/remote-control-rc`) | A "Buying guides" list above the other footer links |
| 6 | `POST /v1/products/<slug>/view` | `204` |
| 7 | Admin → SEO → Product quality | Scores load. **This is the first run of that query on the real database** |
| 8 | Admin → SEO → Daily health → "Run check now"; wait two minutes | A snapshot with a score and an issue list |
| 9 | Admin → AI Platform → Image alt text | Backlog count and a cost estimate (needs Claude configured) |
| 10 | Rich Results Test on one variant product and one single product | No errors |
| 11 | The `CI` workflow | Expected to fail on the 17 old lint errors (R-24). The three deploy workflows should pass |

## 6. Rollback

Code-only, so a revert is a complete rollback.

```powershell
git -C "C:\Toy E com\.claude\worktrees\seo-mission-nov24" revert --no-edit 5a7a0f82..HEAD
```

Then push the branch to `main` on both remotes as in §4.

What a rollback leaves behind, all harmless:
- Rows in `dashboard_snapshots` with keys `seo.health_score` and `seo.google_weekly_clicks`.
- Alt-text drafts in `ai_generated_content` (`entity_type = 'media_asset'`). Approved alt text stays on the images.
- Repeatable jobs `seo-daily-health`, `claude-collect-batches` in Redis. The old code ignores job names it does not know.

## 7. Settings to add when you are ready (none is needed for the deploy)

| Variable | Where | Effect |
|---|---|---|
| `REVALIDATE_SECRET` | Railway API, Railway worker, `khilona-web` Worker | Product edits reach the storefront in seconds |
| `AI_CLAUDE_AUTO_DRAFT=true` | Railway API and worker | New products with a thin description get one content draft |
| `AI_CLAUDE_AUTO_DRAFT_DAILY_LIMIT` | Railway API and worker | Default 25 |
| `GOOGLE_SERVICE_ACCOUNT_JSON`, `GSC_SITE_URL`, `GA4_PROPERTY_ID`, `PAGESPEED_API_KEY` | Railway API and worker | GOOGLE_INTEGRATION_SETUP.md |
