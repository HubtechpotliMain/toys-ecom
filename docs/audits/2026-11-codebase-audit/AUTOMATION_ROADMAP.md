# Automation Roadmap

**Date:** 22 Nov 2026

**Constraints carried through every design below:**

- Reuse BullMQ, the worker service, `AiGatewayService`, `ai_jobs`, `ai_generated_content` and `PimService`.
- Do not add Kafka, n8n or a new datastore.
- **The LLM never holds database or deployment credentials.** It returns JSON. Typed NestJS code validates that JSON and writes it.

---

## 1. Event-driven new-product pipeline

### 1.1 Trigger

- **Today:** `ProductLifecycleEvents.emit` (`apps/api/src/modules/pim/product-lifecycle.events.ts:53`) is in-process and fire-and-forget, so an event is lost if the process dies.
- **Proposed:** a `domain_events` outbox table, written **in the same transaction** as the product write, with these columns:
  - `id`, `type`, `aggregate_id`, `payload`, `created_at`, `processed_at`, `attempts`.
- **Event types:** `product.created`, `product.facts_changed` (facts relevant to content), `product.images_changed`, `product.published`.
- **Drain:** a repeatable `outbox-drain` job on the worker every 15 s. It uses `FOR UPDATE SKIP LOCKED`, the same pattern as the email outbox.
- **Debounce:** the wizard saves in about 6 calls, so the pipeline starts only after **10 minutes of no further changes** to that product, or when staff click "Process now".

### 1.2 Flow

```mermaid
flowchart TD
  E["Outbox event: product.created / facts_changed / images_changed"] --> D{"Debounced 10 min?<br/>AI enabled? Budget left?"}
  D -- no --> W[Wait / skip + log reason]
  D -- yes --> F["1. Fetch authoritative facts<br/>ProductViewAssembler.assemble (DB, not the wizard payload)"]
  F --> H{"2. Input hash changed since last run?<br/>(idempotency key product+task+facts_hash)"}
  H -- no --> X[Skip — nothing new to say]
  H -- yes --> V["3. Validate required facts (deterministic)<br/>name, category, price, ≥1 image"]
  V -- missing --> MQ["Exceptions queue: 'needs data'<br/>list exact missing fields"]
  V -- ok --> MI["4. Missing-info report (deterministic)<br/>age, material, dimensions, brand, GTIN, box contents, battery, warranty"]
  MI --> G["5. Content pack — Claude (Opus 5.5 / Sonnet 5.5 per eval)<br/>SEO title, meta description, short + long description,<br/>selling points, FAQs, missing_facts[]  — JSON schema output"]
  F --> IMG["6. Image analysis — Claude Sonnet 5.5 vision<br/>per image: what is visible, matches product?, alt text,<br/>quality flags (blur, crop, watermark, placeholder)"]
  G --> VAL["7. Validate generated fields<br/>zod schema · length rules · banned-claims list ·<br/>fact grounding (every number/age/material/cert in source) ·<br/>duplicate check vs other products (pg_trgm)"]
  IMG --> VAL
  VAL -- fail --> RG{"Retry once with the<br/>validator's error list?"}
  RG -- still fails --> MQ
  VAL -- pass --> J["8. Judge (different model, low effort)<br/>score 1-5 per field + unsupported claims list"]
  J --> P{"9. Policy: ai.autoApply<br/>never | empty_fields_only"}
  P -- draft --> R["ai_generated_content drafts (run_id)<br/>Admin review queue"]
  P -- auto (empty fields, judge ≥4, no flags) --> WR
  R -- approved --> WR["10. AiContentWriter<br/>snapshot all PIM tables → write via PimService<br/>→ provenance = ai_approved / ai_auto"]
  WR --> PUB{"11. Publish rule"}
  PUB -- product already published --> RV["Revalidate storefront tag product:slug<br/>+ search sync"]
  PUB -- draft product --> KEEP["Stay in workflow — human submits for approval"]
  WR --> LOG["12. ai_runs + ai_request_logs + audit_logs<br/>(run history, cost, prompt version, model)"]
```

### 1.3 Guarantees

- **Manual edits are never overwritten.**
  - Every AI-writable field carries `source` (manual / import / ai_draft / ai_approved / ai_auto) and `locked`.
  - The writer refuses any field whose source is `manual` or `locked`.
  - Overwriting requires an explicit `overwriteManual` flag, the new `ai:overwrite` permission, and a written reason in the audit log.
- **The original data is preserved.**
  - A `product_versions` snapshot of `products`, `product_seo`, `product_content`, `product_media`, specs and compliance is taken before every AI write.
  - A one-click restore covers all of these tables. This is new; today's restore only covers 7 columns.
- **No unsupported claims.**
  - The prompt rule is backed by a deterministic validator.
  - Any age, material, dimension, weight, certification (BIS/ISI/CE/ASTM), warranty, battery, origin or "safe/non-toxic" statement must match a populated source field. Otherwise the draft is rejected and the field is added to `missing_facts`.
- **The model never sets these fields:** price, MRP, stock, slug/URL, status, `is_active`, category, age range, compliance, warranty, specifications.
  - Specifications may be *suggested*, but only when they are extracted from a supplier document, and a human must approve them.
- **Publishing stays a human decision.**
  - AI output can only change the content of a product that is already published, and only through approved or policy-allowed drafts.
  - It can never publish a draft product.

### 1.4 Code changes

| Change | Where | Notes |
|---|---|---|
| Outbox table + writer in product transactions | new `database/src/schema/events.ts`; `PlmRepository`, `PimRepository`, `CatalogService` | Wrap the PIM replaces in transactions at the same time (DATABASE_AUDIT DB-4). |
| `ProductContentPipeline` orchestrator | new `apps/api/src/modules/ai/pipeline/` | One BullMQ job per product run. Steps are idempotent, and state is stored in `ai_runs`. |
| Replace wizard AI buttons | `apps/admin/components/products/wizard/EnterpriseProductWizard.tsx` ~:1311-1408; `wizard-config.ts:91-106` | Each button runs **its own task**. "Generate FAQ" generates FAQs only. Results go to the review drawer. Alt text no longer overwrites reviewed alt. |
| Retire live writes in `ProductCompleteService` | `apps/api/src/modules/ai/services/product-complete.service.ts:196-268` | Route everything through `AiContentWriter`. |
| Exceptions queue UI | admin `/ai/exceptions` (new) | Lists missing data, validation failures, judge flags and image mismatches. |

---

## 2. Safe bulk optimisation of the existing ~750 products

1. **Dry-run plan.** Extend `SeoCatalogService.planBulk` to compute, per product:
   - facts completeness;
   - which fields are empty, AI-generated or manual;
   - the estimated cost.

   Output is a CSV plus a summary. Nothing is written.
2. **Backup.** Take a verified database backup first (SECURITY_AUDIT SEC-2). The run aborts if the last verified backup is older than 24 hours.
3. **Batch run.** Use the Claude Batch API (CLAUDE_API_ARCHITECTURE §2.4) on products in plan order: complete facts first, sparse products last.
4. **Drafts only.** For the first full run, every result goes to `ai_generated_content` grouped by `run_id`, whatever the auto-apply policy says.
5. **Review.** The `/bulk-ai-seo` screen is extended to show:
   - side-by-side current vs proposed text;
   - judge score;
   - flags;
   - approve-all-passing for one category at a time.
6. **Apply.** Approved results are applied in chunks of 25:
   - a snapshot is taken per product;
   - cache invalidation is per product;
   - storefront revalidation is debounced.
7. **Rollback.** `POST admin/ai/runs/:runId/rollback` restores the pre-run snapshot of every product touched by the run.
8. **Measure.** Record a GSC baseline per product (once GSC is connected, §5) and compare it 28 days later.

---

## 3. Product quality score (transparent, single score)

This replaces the two disagreeing scores: `ProductQualityService` (publish gate) and `ProductIntelligenceService` (informational). Both keep their APIs, but are computed from one rule table.

| Group (weight) | Check | Points |
|---|---|---|
| **Identity (15)** | Name 20–120 chars, no ALL CAPS | 5 |
| | Brand set (not placeholder) | 5 |
| | Category + subcategory set | 5 |
| **Facts (25)** | Age range set (`age_min` ≤ `age_max`) | 6 |
| | Material known (attribute or spec) | 4 |
| | Dimensions or weight on default variant | 4 |
| | Box contents listed | 4 |
| | GTIN or MPN on every variant | 4 |
| | Compliance: BIS number or licence where applicable, country of origin, manufacturer | 3 |
| **Media (20)** | ≥ 4 images | 6 |
| | Primary image ≥ 1000 px on the short edge | 4 |
| | No duplicate (pHash distance > 6) | 3 |
| | Alt text on 100% of images, unique per image | 5 |
| | No image flagged as mismatch, blur or placeholder | 2 |
| **Content (25)** | Short description 120–300 chars | 4 |
| | Long description ≥ 150 words | 6 |
| | ≥ 4 selling points | 4 |
| | ≥ 3 FAQs | 4 |
| | No unsupported claims (validator) | 4 |
| | Description similarity to any other product < 0.6 | 3 |
| **SEO (10)** | Meta title 50–60 chars, unique | 4 |
| | Meta description 140–160 chars, unique | 4 |
| | Focus keyword in title | 2 |
| **Commerce (5)** | Price > 0, MRP ≥ price | 3 |
| | Stock > 0 or backorder flag | 2 |

**Using the score:**

- Each product shows a **list of the failed checks with the reason and the field to fix.** The score is the sum of passed points, out of 100.
- Publish gate: score ≥ 70 **and** every Identity and Commerce check passed. This is configurable via the existing settings keys.
- AI content generation runs only on products that pass Identity and have at least one image. Sparse-fact products get the missing-info report instead of padded copy.

---

## 4. Image SEO pipeline

For every product image, triggered on `product.images_changed` plus a one-off backlog run:

1. **Deterministic pre-checks**, with no model:
   - dimensions and file size (warn if the short edge is under 800 px);
   - corrupted or undecodable files (sharp throws);
   - missing derivative variants;
   - exact duplicates (sha256);
   - near-duplicates (pHash Hamming distance ≤ 6 within the product and across the catalogue — needs a proper comparison, because btree indexes cannot do it; at about 4,000 images an in-memory comparison in the worker is fine);
   - a blur score (Laplacian variance via sharp).
2. **Vision analysis** with Claude Sonnet 5.5, all images of a product in one call. The model returns, per image:
   - a description of what is visible: product, angle, packaging, lifestyle or plain background;
   - `matches_product` (yes / no / unsure) against the product name and category;
   - quality flags: watermark, third-party logo, placeholder, collage, text-heavy;
   - **alt text**: 40–125 characters, describes *this* image, unique within the product, no keyword stuffing, and no claims that are not visible.
3. **Validation**, after the model returns:
   - alt text differs from the product name;
   - no alt text is duplicated within the product;
   - banned-claims check.
4. **Write path:**
   - Empty alt text is filled directly, which is safe.
   - Existing alt text gets a draft only.
   - Mismatched or flagged images go to the exceptions queue and are **never removed automatically**.
5. **The pipeline never alters the image itself.** Product appearance is never edited by AI unless explicitly requested.
6. **Delivery fixes:**
   - an R2 custom domain;
   - all gallery images in the sitemap image extension, not only the thumbnail;
   - descriptive R2 key names for *new* uploads (`<product-slug>-<n>.jpg`). Existing keys are kept, so URLs do not break.

---

## 5. SEO monitoring, Search Console and GA4 intelligence

### 5.1 Daily deterministic monitor

Built on the existing worker and the SEO control center. The check list is in TECHNICAL_SEO_AUDIT §5. It covers:

- missing or duplicate titles and descriptions;
- canonical mistakes;
- broken links and images;
- invalid JSON-LD;
- sitemap vs database vs feed count mismatch;
- robots.txt changes and noindex mistakes;
- availability mismatch;
- orphan pages;
- internal-linking gaps (products with fewer than 3 inbound internal links);
- thin collections.

### 5.2 Google Search Console integration

- **Not present today.**
- **Prerequisite (owner action):** a Google Cloud service account added as a *restricted* user on the GSC property.
- **New pieces:**
  - a `googleapis` client in a new `apps/api/src/modules/seo/gsc/` module;
  - a nightly job that pulls the Search Analytics API (page × query, 28 days) into `gsc_page_daily` and `gsc_query_daily`;
  - URL Inspection API calls for at most 50 pages per day, to stay within quota.

### 5.3 GA4 integration

- **Not present server-side.**
- The GA4 Data API needs the same service account, with Viewer access on the property.
- Pull landing-page sessions, conversions and revenue per page each night.
- Fix the 6 missing ecommerce events on the client first (TECHNICAL_SEO_AUDIT §4).

### 5.4 Intelligence reports

Weekly. The data is computed by SQL. An LLM is used only to word the summary, and **is not given permission to invent numbers**: the summary prompt receives the computed table and may only reference values in it.

| Report | Rule |
|---|---|
| High impressions, low CTR | Impressions ≥ 200, CTR < 1.5%, position ≤ 15 → candidate for a title and meta rewrite (feeds the AI pipeline as a `seo_rewrite` task with the real queries) |
| Declining organic traffic | Clicks down ≥ 30% over 28 days vs the previous 28 days, with ≥ 20 clicks before |
| High-performing products | Top 20 by organic revenue → protect them (lock content, monitor) |
| Poor visibility | Indexed but < 10 impressions in 28 days → check internal links and content depth |
| Query opportunities | Queries with position 8–20 and no dedicated page → content or collection suggestions for a human |

**If GSC or GA4 is not connected, the reports say "no data". They never estimate.**

---

## 6. Continuous website monitoring

| Signal | Source today | Add | Severity rule |
|---|---|---|---|
| Broken routes / 5xx | Sentry (API), `performance_client_errors` (web) | Synthetic check every 5 min of home, one category, one PDP, cart, `/v1/health/ready` | 2 consecutive failures = **critical** |
| Broken images | — | Daily crawl of image URLs from the sitemap at concurrency 2 | Image on a published product = high |
| JavaScript errors | `performance_client_errors` | Alert when a new fingerprint has more than 20 events per hour | High |
| API failures | Sentry, request logs | Error-rate alert per route group | ≥ 2% for 10 min = high |
| Slow pages | WebVitalsReporter | Weekly p75; alert on a regression of more than 20% | Medium |
| Database failures | `health/ready` | Alert on pool exhaustion or `statement_timeout` spikes | Critical |
| Failed background jobs | `ai_jobs`, `bulk_operations`, BullMQ failed set | Exceptions list plus a daily digest | Medium; a stuck job older than 1 h = high |
| Product page regressions | — | Daily: every published product returns 200 with `index` and valid Product JSON-LD | Any noindexed published product = **critical** |
| SEO validation failures | The new monitor (§5.1) | — | As per the monitor table |
| Backups | — | Alert if no verified backup in 26 h | **Critical** |

- **Alert channels:** fix CI request signing (SEC-7) so `ops/ci/alert` works, then route critical alerts to email and the `OPS_ALERT_WEBHOOK_URL`. The WhatsApp queue has no consumer today.
- **Severity levels:**
  - **critical:** page the owner now;
  - **high:** same-day fix;
  - **medium:** weekly digest;
  - **low:** backlog.

## 7. Automatic fixes vs protected changes

| Allowed automatically (with audit log + retry limit) | Requires a human, a backup and a rollback path |
|---|---|
| Re-run failed SEO generation (≤ 2 retries) | Database migrations |
| Retry failed background jobs (BullMQ attempts) | URL or slug changes (they create redirects) |
| Fill **empty** alt text from the validated vision result | Product deletion or archiving |
| Correct generated metadata that fails length rules (regenerate, never truncate mid-word) | Price, MRP, coupon and stock changes |
| Reprocess failed image derivatives | Theme or design changes |
| Regenerate the sitemap or feed, and revalidate the storefront | Checkout, payment or shipping changes |
| Refresh caches | Security configuration, secrets, auth |
| — | Overwriting any manual or locked field |

**Hard rule:** no automated process — AI or otherwise — receives production database credentials beyond the service's own scoped role, deploy rights, or the ability to run migrations. Claude is called **by** the application and returns data. It never executes actions.

---

## 8. Further opportunities (with business purpose)

| Feature | Business purpose | Status / dependency | Priority |
|---|---|---|---|
| Frequently bought together | AOV | **Exists**, from co-purchase rollups. Improve once there are more orders (18 orders in the Sept audit). | — |
| Recently viewed | Return visits | **Exists** | — |
| Smart recommendations | Discovery | Relationship rules exist. Fix `is_active` filtering and server-render links. | P2 |
| Search relevance | Conversion | Meili rebuilt in Oct 2026. Add zero-result query reports from `search_logs`. | P2 |
| Collection discovery | SEO + discovery | AI *suggests* collection membership; a human approves. | P2 |
| Product comparison | Conversion on similar toys | `/compare` exists. Low priority. | P3 |
| Automated merchandising | Homepage freshness | Rule-based rails (new, trending, back in stock) from existing scores. No LLM needed. | P3 |
| Review / feedback analysis | Product quality | **Blocked**: 0 reviews exist. Collect reviews first (post-delivery email). | P3 |
| Inventory insights | Stock-outs on bestsellers | SQL report: bestsellers with < 7 days of cover | P3 |
| Conversion funnel monitoring | Find drop-off | Needs the 6 missing GA4 events | P2 |
