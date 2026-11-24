# Remaining Tasks and Resume Checklist

> **Update, 24 Nov 2026 (later the same day).** The four commits described here were approved, merged to `main` on both repositories and deployed at 02:20 UTC (`5a7a0f82`). Post-deploy checks on the live site passed. Phase 2 work is on the same branch, not yet deployed. **This list is superseded by `../SEO_REMAINING_TASKS.md`**, which gives every item a status. Q-1 (deploy) is done.

**Date:** 24 Nov 2026 · **Branch:** `claude/seo-mission-nov24` in `.claude/worktrees/seo-mission-nov24` (local commits, not pushed).

## A. Approval queue: decisions only you can make

Nothing here was changed. Each item says exactly what would change.

| # | Decision | What happens on yes | Risk |
|---|---|---|---|
| Q-1 | **Deploy this branch** | Merge to `main`; storefront and admin rebuild on Cloudflare; API restarts on Railway. No migration, no data change | Low. Code-only; a revert is a full rollback. Post-deploy checks are in SEO_IMPLEMENTATION_REPORT §5 |
| Q-2 | Set a dedicated `REVALIDATE_SECRET` (same value on the Railway API and worker, and as a runtime variable on the `khilona-web` Worker) | Product and category edits appear on the storefront within seconds | None. Without it, edits appear on the 60 to 300 s timers as today |
| Q-3 | Confirm Claude is switched on: `ANTHROPIC_API_KEY` and `AI_CLAUDE_ENABLED=true` on both Railway services | Enables the content run. The admin SEO page will read "Claude: configured" after the deploy | Spend, capped at `AI_CLAUDE_BUDGET_USD` (default $90) |
| Q-4 | Run the content batch for the 221 short descriptions (about $17 after a $5 evaluation) | Drafts appear in `/ai/claude-drafts` for staff approval | Promotional credit expires 3 Dec 2026 |
| Q-5 | Homepage title → "Khilona Junction \| Buy Toys Online in India" and the description in HOMEPAGE_SEO_AUDIT H-2 | Two-line code change | Changes how the homepage appears in search |
| Q-6 | Return shipping: is it free, or does the customer pay? | Structured data and the policy page state it | Today neither says, so the markup is silent |
| Q-7 | Deactivate about 27 brands with no products (list in CATEGORY_SEO_AUDIT §2) | They leave the brand filter and `/brands` | Reversible in admin |
| Q-8 | Fix the Khilona Junction brand page description that names LEGO and Hot Wheels | One field in admin | None |
| Q-9 | "Toys & Games" (34 products, 28-character description): keep with a real introduction, or merge | Copy, or a category move with a redirect | A merge changes URLs; needs a redirect plan |
| Q-10 | Split Action Figures (110 products, no subcategories) | New subcategories; products reassigned | Staff time |
| Q-11 | Replace the homepage tile that loads an image from Amazon | New upload in the CMS | None |
| Q-12 | Attach a custom domain to the media bucket (for example `images.khilonajunction.com`) | Images leave the `r2.dev` development host | Touches the media bucket's public settings; do it deliberately |
| Q-13 | Set `NEXT_PUBLIC_SOCIAL_PROFILES` as a build variable (value in SOCIAL_MEDIA_STRATEGY §2) | `sameAs` appears in structured data | None |
| Q-14 | Sign in to Search Console in the app's browser pane, or create the read-only service account | Real query, indexing and Core Web Vitals data | None (read-only) |

## B. Data entry: cannot be generated

| # | Task | Count | Where |
|---|---|---|---|
| D-1 | Scan barcodes (GTIN) into variants | 749 products | Product wizard → variants |
| D-2 | Set the real manufacturer brand | 365 products | Product wizard → general |
| D-3 | Enter the age range printed on the box | 191 products | Product wizard → general |
| D-4 | Weight and dimensions | Nearly all (0 of 30 sampled have a weight) | Product wizard → variants |
| D-5 | Manufacturer and country of origin | 29 of 30 sampled lack a manufacturer | Product wizard → compliance |
| D-6 | Correct wrong categories and brands | Start with the two in PRODUCT_SEO_AUDIT §4 | Product wizard |
| D-7 | Assign subcategories | 7 of 30 sampled have none | Product wizard |

The worklist is `data/product-inventory.csv`; filter the `flags` column (`no_gtin_mpn`, `generic_brand`, `no_age`, `short_description`). After the deploy the admin SEO page shows the live counts and samples.

## C. Engineering backlog (not built)

| # | Task | Size | Depends on |
|---|---|---|---|
| R-1 | Batch alt-text job over about 3,400 gallery images | Medium | Budget decision; provider choice |
| R-2 | Daily SEO health job with a stored snapshot and an alert | Medium | Approval for one additive table; a notification channel |
| R-3 | Search Console and GA4 weekly pull | Medium | Q-14 |
| R-4 | `ProductGroup` structured data for multi-variant products | Medium | A variant URL convention |
| R-5 | All gallery images in the product sitemap | Small | Gallery URLs in the list API |
| R-6 | "Buying guides" block on category pages linking to the matching blog posts | Small | The mapping in CONTENT_STRATEGY §5 |
| R-7 | Shorter subcategory title template | Small | Search Console data |
| R-8 | Unified, transparent product quality score | Medium | Your sign-off on weights (it gates publishing) |
| R-9 | Stop counting server fetches as product views. The public product endpoint records a view on every call, including storefront page regenerations and each feed refresh, so view counts and trending are inflated | Small | Decide where a "view" should be counted (a browser beacon) |
| R-10 | Version snapshots and one-click rollback for AI writes; per-field provenance locks | Large | — |
| R-11 | Automatic drafting on product create (outbox + debounce) | Large | R-10 |
| R-12 | Homepage HTML weight (590 KB) | Medium | Field performance data |
| R-13 | Wire in or remove the unused admin SEO metadata overrides | Small | — |
| R-14 | ISR opt-in for `/policies/[slug]` and `/collections/[slug]` | Small | — |
| R-15 | Cosmetic: two robots metas on 404; no H1 on the unknown-product 404; `href="?"` on page 1; blog index title | Small | — |
| R-16 | Housekeeping: remove the 0-byte files a tool hook leaves in the repository root | Small | Touches the shared checkout |

## D. Verification not done

| # | Item | Why |
|---|---|---|
| V-1 | Google Rich Results Test on the new product markup | Needs a deployed URL |
| V-2 | The category cache fix on Cloudflare itself | Verified on `next start`. The Workers adapter has its own cache layer; the post-deploy header check confirms it |
| V-3 | Product revalidation end to end | Needs the deployed API and a matching secret (Q-2) |
| V-4 | Full crawl for broken links and orphan pages | A burst crawl has caused cached "not found" pages before; needs the render-key path at low concurrency |
| V-5 | Field Core Web Vitals | Needs Search Console or CrUX |
| V-6 | The Merchant Center account's view of the feed | Needs your sign-in |
| V-7 | Security review of the commits | The automatic review of the first commit timed out; it runs again on push |

## E. To resume this work

1. `cd "C:\Toy E com\.claude\worktrees\seo-mission-nov24"` and `git log --oneline e4756bfd..HEAD`.
2. Read `OVERNIGHT_EXECUTION_SUMMARY.md`, then this file.
3. Tests: `pnpm --filter @repo/web test`, `pnpm --filter @repo/api test`, `pnpm --filter @repo/admin test:unit`.
4. Local production build of the storefront (from `apps/web`, PowerShell):
   `$env:NEXT_DIST_DIR='.next-build'; $env:NEXT_PUBLIC_API_URL='https://api.khilonajunction.com/v1'; $env:NEXT_PUBLIC_SITE_URL='https://www.khilonajunction.com'; npx next build`
   Do not run `next typegen` first: it hangs on this machine. Restore `next-env.d.ts` afterwards.
5. Next actions in order: Q-1 (deploy) → post-deploy checks → Q-2 → Q-14 → Q-3 and Q-4 before 3 Dec.
