# SEO Remaining Tasks

> **Deployed 24 Nov 2026.** Phase 2 (`503fa960`) was approved and pushed to `main` on both repositories at 03:25 UTC. The storefront and admin went live within minutes; the API went live at 04:46 UTC after the Railway deployment stalled for about 80 minutes and was restarted from the dashboard. Verified live afterwards: API health reports `503fa960`; the view beacon answers 204; the new admin routes exist and require sign-in (401 without); variant markup, buying guides, policy caching and pagination links are correct. Items below marked "Implemented but not deployed" are now deployed; the ones that need an admin sign-in (the four new admin screens, the first real run of the quality and alt-text queries, the daily health run) are deployed but not yet verified.

**Updated:** 24 Nov 2026, phase 2 · **Branch:** `claude/seo-mission-nov24`, three commits ahead of the deployed `main` (`5a7a0f82`). Those three commits are **not pushed and not deployed**.

Statuses used: Completed and verified · Implemented but not deployed · Implemented but not verified · Waiting for credentials · Waiting for business information · Waiting for approval · Blocked · Not started.

"Verified" means checked against the live site or by a test named in SEO_TEST_REPORT.md. Code that exists but has only unit tests is "Implemented but not deployed".

## 1. Needs you

| # | Item | Status | What is needed |
|---|---|---|---|
| A-1 | Deploy phase 2 (the three new commits) | Waiting for approval | Your go-ahead. Checklist: DEPLOYMENT_CHECKLIST.md. No database migration |
| A-2 | Dedicated `REVALIDATE_SECRET` on the Railway API, the Railway worker and the `khilona-web` Worker | Waiting for credentials | Set the same random value in all three. Until then product edits reach the storefront on the 60 to 300 s timers |
| A-3 | Confirm `ANTHROPIC_API_KEY`, `AI_CLAUDE_ENABLED=true`, `AI_CLAUDE_BUDGET_USD` on **both** Railway services | Waiting for credentials | I cannot read Railway settings. Check: admin → SEO → Dashboard shows "Claude: configured (model, spend cap)". The worker needs the same values or batches are never collected |
| A-4 | Claude content run for the 221 short descriptions | Waiting for approval | After A-3: 20-product evaluation (about $5), then the batch (about $17). Promotional credit expires **3 Dec 2026** |
| A-5 | Image alt-text run (about 3,400 photos) | Waiting for approval | After A-1 and A-3: admin → AI Platform → Image alt text → "Run a sample of 8 products", read the results, then "Submit the full batch" (estimated about $10; the page shows the live estimate) |
| A-6 | Switch on automatic drafting for new products | Waiting for approval | Set `AI_CLAUDE_AUTO_DRAFT=true` on the API and worker. Drafts only, 25 a day at most |
| A-7 | Google Search Console, GA4, PageSpeed | Waiting for credentials | GOOGLE_INTEGRATION_SETUP.md: one service account, four settings |
| A-8 | An alert recipient for SEO health | Waiting for business information | Add an email in admin → Analytics → Alerts → Channels. With none set, alerts go to every active admin |
| A-9 | Homepage title and description wording | Waiting for approval | Exact text in `2026-11-24-mission/HOMEPAGE_SEO_AUDIT.md` H-2 |
| A-10 | Return shipping: free, or customer pays | Waiting for business information | Then structured data and the policy page can state it |
| A-11 | Deactivate about 27 brands with no products | Waiting for approval | List in `2026-11-24-mission/CATEGORY_SEO_AUDIT.md` §2 |
| A-12 | Khilona Junction brand description that names LEGO and Hot Wheels | Waiting for approval | One field in admin |
| A-13 | "Toys & Games": keep with a real introduction, or merge | Waiting for business information | A merge needs a redirect plan |
| A-14 | Split Action Figures (110 products) into subcategories | Waiting for business information | The subcategory names you want |
| A-15 | Homepage tile that loads its image from Amazon | Waiting for approval | Upload a replacement in the CMS |
| A-16 | Custom domain for the media bucket | Waiting for approval | Touches the bucket's public settings; do it deliberately |
| A-17 | `NEXT_PUBLIC_SOCIAL_PROFILES` build variable | Waiting for business information | The profile URLs |

## 2. Data entry (cannot be generated)

The worklist is now in the admin: **SEO → Product quality**, then click a line under "What is missing". After deploy.

| # | Task | Count (24 Nov) | Status |
|---|---|---|---|
| D-1 | GTIN or MPN | 749 products | Waiting for business information |
| D-2 | Real manufacturer brand | 365 | Waiting for business information |
| D-3 | Age range | 191 | Waiting for business information |
| D-4 | Weight and dimensions | Nearly all (0 of 30 sampled had a weight) | Waiting for business information |
| D-5 | Manufacturer | 29 of 30 sampled lack one | Waiting for business information |
| D-6 | Wrong categories and brands | Two known; more likely | Waiting for business information |
| D-7 | Subcategories | 7 of 30 sampled had none | Waiting for business information |

## 3. Engineering

| # | Item | Status | Evidence or what is left |
|---|---|---|---|
| R-1 | Batch alt text over the gallery | Implemented but not deployed | Claude vision, drafts only, review page. SQL run against an in-memory Postgres; **no real image has been sent to the model yet** |
| R-2 | Daily SEO health job, stored snapshots, alert | Implemented but not deployed | 14 tests. No migration: one row a day in the existing `dashboard_snapshots` table |
| R-3 | Search Console and GA4 weekly pull | Waiting for credentials | Code and tests exist; never run against Google |
| R-4 | `ProductGroup` structured data | Implemented but not deployed | Unit-tested. Rich Results Test not run (needs a deployed URL) |
| R-5 | All gallery images in the product sitemap | Not started | The product list API returns one image per product; needs a sitemap-specific endpoint |
| R-6 | Buying-guide links on category pages | Implemented but not deployed | 8 categories mapped; only posts the CMS lists as published are linked |
| R-7 | Shorter subcategory title template | Not started | Decide with Search Console data |
| R-8 | Product quality score | Implemented but not deployed | Read-only, 21 named checks. It does **not** change the publish gate |
| R-9 | Product views counted from the browser | Implemented but not deployed | Server renders and feed refreshes no longer count |
| R-10a | Rollback for approved alt text | Implemented but not deployed | Restores the previous value; refuses if someone edited since |
| R-10b | Version snapshots and rollback for product content; per-field locks | Not started | Today an approval records the replaced value per field in the audit log |
| R-11 | Automatic drafting for new products | Implemented but not deployed | Off by default (A-6). No new table: a delayed queue job per product |
| R-12 | Homepage HTML weight (590 KB) | Not started | Needs field performance data first |
| R-13 | Unused admin SEO metadata overrides | Not started | Wire in or remove |
| R-14 | ISR for `/policies/[slug]` | Implemented but not deployed | `/collections/[slug]` reads the query string and stays dynamic |
| R-15 | `href="?"` on page 1 | Implemented but not deployed | Tests updated |
| R-15b | Two robots metas on 404; no H1 on the unknown-product 404; blog index title | Not started | Cosmetic |
| R-16 | Stray 0-byte files a tool hook creates | Not started | Touches the shared checkout |
| R-17 | Batches collected automatically | Implemented but not deployed | Every 15 minutes on the worker |
| R-18 | Merchant Center API | Not started | The feed itself is live and verified (749 items); account-side errors need Content API access |
| R-19 | Category and brand copy by Claude | Not started | The content task covers products only |
| R-20 | Admin page for reviewing suggested internal links | Not started | Related-product links are automatic and live; no review screen |
| R-21 | Full low-concurrency crawl (broken links, orphans) | Not started | The daily job samples 14 pages; it is not a crawl |
| R-22 | Social content generation and publishing | Not started | No publishing integration exists. Plans: `2026-11-24-mission/SOCIAL_MEDIA_STRATEGY.md` |
| R-23 | Keyword and competitor systems | Blocked | No keyword-data provider; Search Console not connected |
| R-24 | Fix the 17 lint errors that fail the `CI` workflow | Not started | In files this work did not touch; CI has failed on every `main` push since 31 Oct |

## 4. Phase 1, for the record

| Item | Status | Evidence |
|---|---|---|
| Category pages cached at their public path | Completed and verified | Live: `x-nextjs-cache: HIT`, about 190 ms |
| Sitemaps cached | Completed and verified | Live: `categories.xml` HIT, about 200 ms |
| Related links on product pages | Completed and verified | Live: 8 product links, 2 listing links |
| Offer markup (MRP, free shipping, no free-returns claim) | Completed and verified | Live HTML. Rich Results Test not run |
| Merchant feed sale price and extra images | Completed and verified | Live: 749 items, 748 sale prices, 2,248 extra images |
| Storefront refresh on product edit | Implemented but not verified | Needs A-2 |
| Catalogue-fact findings in admin | Implemented but not verified | Needs an admin sign-in to look at `/seo` |

## 5. To resume

1. `cd "C:\Toy E com\.claude\worktrees\seo-mission-nov24"`, then `git log --oneline 5a7a0f82..HEAD`.
2. Read this file, then DEPLOYMENT_CHECKLIST.md.
3. Tests: `pnpm --filter @repo/web test`, `pnpm --filter @toy-ecom/api test`, `pnpm --filter @toy-ecom/admin test:unit`.
4. Highest-value next step: A-1, then A-3 and A-5.
