# SEO Automation Architecture

**Updated:** 24 Nov 2026, phase 2. Extends `2026-11-24-mission/SEO_AUTOMATION_ARCHITECTURE.md` (what existed before tonight) with what phase 2 added. Everything marked "new" is on the branch and not deployed.

**Two principles run through all of it.**
1. The model never writes to the catalogue. It returns JSON; server code validates it and stores a **draft**; a person approves.
2. Checks that can be done with code are done with code. A model is used only to write text or look at a photo.

## 1. Scheduled work

All of it runs on the existing BullMQ `seo` queue, on the Railway worker. No new service, no new table.

| Job | Every | What it does | Where |
|---|---|---|---|
| `sitemap:drain` | 5 min | Existing | `seo/engines/seo-jobs.service.ts` |
| `seo:daily-health` (new) | 24 h | Health snapshot, comparison with yesterday, one grouped alert | `seo/health/` |
| `seo:google-weekly` (new) | 7 days | Search Console, GA4, PageSpeed pull. Scheduled only when a source has credentials | `seo/google/` |
| `claude:collect-batches` (new) | 15 min | Collects finished Claude batches into drafts. Scheduled only when Claude is enabled | `ai/claude/claude-automation.service.ts` |
| `claude:auto-draft` (new) | 10 min after a product's last save | One content draft for a qualifying new product. Off by default | same |

**Dependency to confirm after deploy:** these need the worker to consume the `seo` queue. With `QUEUE_MODE=critical` the worker handles only email, push, search-sync and AI, and none of the above would run. The sitemap drain has the same dependency, so it is probably already right. Proof: admin → SEO → Daily health shows a snapshot the day after deploy.

## 2. New product → SEO workflow

```
Staff create or edit a product in the wizard
        │
        ▼
CatalogCacheService.onProductWrite(productId)        every product write passes here
        ├─► catalogue cache evicted                              (existing)
        ├─► storefront product:{slug} revalidated, debounced     (phase 1, live)
        └─► scheduleClaudeAutoDraft(productId)                   (new; off unless AI_CLAUDE_AUTO_DRAFT=true)
                    │  delayed job, id = product id, so repeated saves collapse into one
                    ▼  10 minutes after the last save
            decideAutoDraft()   name + category + at least one image
                    │           description under 300 characters
                    │           no earlier Claude drafts for this product
                    │           under the daily limit (default 25)
                    ▼
            ClaudeContentService.generateOne(writeDrafts: true)
                    │  spend cap checked first; facts-only prompt; claims validator
                    ▼
            Drafts in ai_generated_content  ──►  admin /ai/claude-drafts  ──►  Approve / Edit / Reject
```

Product saves are never slowed: the write path only enqueues a job.

**Still manual:** the wizard's own "missing fields" prompts, category suggestion, and publishing. Auto-publish does not exist and was not added.

## 3. Image alt text (new)

```
admin /ai/alt-text
   │  backlog  = gallery photos of published products with NO alt text and no waiting draft
   │  plan     = products, photos, estimated cost, remaining budget
   ├─ "Run a sample of 8 products"  → synchronous, results shown at once, drafts written
   └─ "Submit the full batch"       → Message Batch (half price), collected every 15 minutes
            │
            ▼
   Claude vision (CLAUDE_VISION_MODEL, default Sonnet 5.5), up to 8 photos of one product per request
            │  returns per photo: alt, role, matches_product, confidence, issue
            ▼
   checkAltTexts()   20 to 125 characters · not just the product name · unique within the product
            │         no "image of" · no claim a photo cannot show (age, size, safety, "best")
            │         flagged when the photo may not show the product, confidence is low, or the photo has a problem
            ▼
   Draft per image (entity_type = media_asset)
            ▼
   Review: edit, Approve, Reject · "Approve the N that passed every check" for clean, confident drafts only
            ▼
   media_assets.alt_text   ← the column the storefront gallery reads
```

Guarantees, each covered by a test or the SQL check:
- An image that already has alt text is never a candidate and is never overwritten unless a reviewer passes `overwrite`.
- An approval can be rolled back; the rollback refuses if someone edited the text since.
- A second draft for the same image is refused while one is waiting.
- Original image files are never touched.

**Earlier defect this fixes:** the older single-image alt tool wrote approvals to `product_images.alt`, a table the gallery does not read. That tool is left as it is; the new path writes the right column.

## 4. Daily health (new)

Sources per run: the control center's findings from stored data; robots.txt (hashed and compared with yesterday); the sitemap index and product sitemaps (URL count against published products); the Merchant feed (item count); 14 rendered pages chosen by a daily rotation (home, `/products`, 8 products, 4 categories), fetched one at a time with a two-second gap.

Each page is checked for: status, title, meta description, canonical equal to its own URL, `noindex`, exactly one H1, JSON-LD that parses, Product markup on product pages, and a response over 8 seconds.

**Score** = 100 minus a fixed penalty per distinct issue: critical 25, high 8, medium 3, low 1. One issue counts once however many pages show it. Every lost point maps to a line in the issue list. It is a count of known problems, not a Google score.

**Alert rule:** only an issue that is new today, critical or high, and not a standing catalogue gap. Existing gaps (191 products without an age) stay on the dashboard and are never re-sent each morning. One message per run, through the existing alert channels (`analytics_alert_channels`: email or WhatsApp); with none configured it falls back to emailing active admins.

**Storage:** one row per day in `dashboard_snapshots` (`metric_key = 'seo.health_score'`, the snapshot in `metadata`).

## 5. Product quality score (new)

One query over published products, 21 named checks in six groups (identity 15, facts 25, media 20, content 25, SEO 10, commerce 5). The admin shows the failed checks, most common first, and each is labelled by who can fix it: staff must enter a fact, content can be drafted, or photos are needed.

Deliberate limits: no credit for length past 300 characters, no keyword-density check, a duplicated description costs 10 points. It is **read-only and does not gate publishing**; `ProductQualityService` still owns that.

## 6. Google data (new, waiting for credentials)

`seo/google/`: service-account sign-in (RS256 JWT, read-only scopes), Search Console Search Analytics and Sitemaps, GA4 Data API filtered to organic search, PageSpeed with field data kept apart from the lab score. Stored weekly in `dashboard_snapshots` (`seo.google_weekly_clicks`). Setup: GOOGLE_INTEGRATION_SETUP.md.

## 7. Controls

| Control | How |
|---|---|
| Claude on or off | `AI_CLAUDE_ENABLED`, `ANTHROPIC_API_KEY` |
| Spend ceiling | `AI_CLAUDE_BUDGET_USD` (default $90). Checked before every call and batch against recorded spend plus reservations for open batches, alt-text batches included |
| Models | `CLAUDE_CONTENT_MODEL`, `CLAUDE_VISION_MODEL`, `CLAUDE_JUDGE_MODEL` |
| Automatic drafting | `AI_CLAUDE_AUTO_DRAFT`, `AI_CLAUDE_AUTO_DRAFT_DAILY_LIMIT` |
| Live writes by AI | `AI_PRODUCT_COMPLETE_LIVE_WRITES`, unset in production. Nothing added in phase 2 writes live |
| Review | `/ai/claude-drafts` (content), `/ai/alt-text` (photos) |
| Rollback | Alt text: per draft. Product content: the audit log holds the replaced value; no one-click rollback yet |

## 8. Untrusted input

Product names and descriptions come from suppliers, and photos can contain text. Both prompts state that such text is data, never instructions. The model has no tools, no credentials and no way to act: its only output is JSON that code validates before anything is stored, and a person approves before anything is published.

## 9. Not built

Version snapshots and field locks for product content; category and brand copy generation; an internal-link review screen; a full crawl; Merchant Center API; social publishing; keyword and competitor data. Reasons and sizes are in SEO_REMAINING_TASKS.md §3.
