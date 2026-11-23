# SEO Automation Architecture

**Date:** 24 Nov 2026 · This describes what runs today, what was added tonight, and what is designed but not built. It extends `docs/audits/2026-11-codebase-audit/AUTOMATION_ROADMAP.md` (22 Nov) and does not replace it.

**Principle carried through:** the model never holds database or deployment credentials. It returns JSON; typed server code validates it and writes it. Deterministic checks use code, not a model.

## 1. What exists today (verified in code)

| Piece | Where | State |
|---|---|---|
| Central Claude service | `apps/api/src/modules/ai/claude/` (`ClaudeClientService`, `ClaudeContentService`) | Built. Official SDK. All Claude calls go through it |
| Structured output | `content-pack.task.ts`: JSON schema sent to the API, result re-validated with zod | Built |
| Prompt versioning | Prompt id `content_pack.v1`, in code | Built |
| Fact checker | `claims.validator.ts`: rejects ages, materials, measurements, batteries, certifications, warranty, origin, safety superlatives and prices that the product record does not support | Built |
| Spend ceiling | `AI_CLAUDE_BUDGET_USD` (default $90), checked against recorded spend plus open-batch reservations before every call or batch | Built |
| Cost and token tracking | `ai_request_logs` (`provider = 'claude'`, cache tokens in metadata), prices in `claude-pricing.ts` | Built |
| Batching | Message Batches for a product list or all active products; rows in `ai_jobs` with status `submitted` | Built |
| Idempotent collection | Results collected by `custom_id`; drafts written once | Built |
| Drafts and review | `ai_generated_content`; admin page `/ai/claude-drafts` with live value beside draft, fact-check flags, Approve / Edit / Reject | Built |
| Audit trail | Approval records the value being replaced | Built |
| Live-write switch | `AI_PRODUCT_COMPLETE_LIVE_WRITES` must be explicitly true for any direct write; unset in production | Built |
| Gateway routing | Admin SEO text requests go to Claude when enabled; customer-facing features never do; image requests stay on the Gemini/OpenAI vision chain | Built |
| Image alt text | `ImageAiService`: sends the real image, returns a draft, one image per call | Built, no batch |
| SEO queue worker | `seo-jobs.service.ts` on the `seo` BullMQ queue; repeatable `sitemap:drain` every 5 minutes | Built |
| SEO control center | `GET /v1/admin/seo/control-center` and admin `/seo`: deterministic findings from stored data | Built |
| Search sync and cache eviction on product write | `ProductLifecycleEvents`, `CatalogCacheService` | Built |

**Whether Claude is switched on in production is not known to this session.** It needs `ANTHROPIC_API_KEY` and `AI_CLAUDE_ENABLED=true` on both Railway services. The admin SEO page now shows the answer (see §2).

## 2. Added tonight (on branch, not deployed)

| Addition | What it does |
|---|---|
| Storefront refresh on product change | `StorefrontProductRevalidator`: every product write schedules a debounced revalidation of `product:{slug}` on the storefront. Five seconds of quiet per batch; more than 25 products in one batch sends the single `product` tag instead. Never throws, never blocks a save |
| Catalogue-fact findings | Control center now reports: gallery images without alt text, products without age, with a placeholder brand, without GTIN/MPN, with fewer than three images, and active categories without a description or meta description. Each query is guarded: a missing table or column yields "unknown" for that figure, not a broken page |
| Claude status in admin | Claude counts as a live provider (it was ignored, so the page could say "no live AI provider" while Claude was working) and its model and spend cap are shown |
| Cached sitemaps | Child sitemaps are stored for an hour instead of rebuilt per request |

## 3. Monitoring: what runs and what is designed

### Runs today
- On demand: the control center, when an admin opens `/seo`.
- Manual: `pnpm --filter @repo/web seo:validate:prod` crawls up to 120 URLs and checks rendered HTML.

### Designed, not built

**Daily (deterministic, on the worker, `seo` queue, one repeatable job `seo:daily-health`)**

| Check | Source | Alert when |
|---|---|---|
| Control-center findings | The existing `overview()` | Any critical finding, or a count rising more than 10% day on day |
| Sitemap vs catalogue vs feed counts | Three HTTP reads | Difference above 1% |
| robots.txt unchanged | Hash against yesterday | Any change |
| Sampled rendered pages (20 a day, rotating, one request every 2 s, with the storefront render key) | HTML | Missing title, canonical not self, `noindex` on a product or category, invalid JSON-LD, 5xx |
| Broken internal links on the sampled pages | HEAD requests | Any 404 |
| AI job failures and stuck jobs | `ai_jobs` | Any stuck for over an hour |
| Claude spend | `ai_request_logs` | 80% of the ceiling |

It needs one small additive table (`seo_health_snapshots`: date, JSON) to compare day on day, and a notification channel. Both need your approval: the production migration ledger has skipped migrations before, so a new migration should be applied deliberately, not as a side effect of a deploy.

**Weekly (needs Search Console access, §5)**
Queries and pages gaining or losing more than 30% of clicks; pages at positions 8 to 20 with impressions; high-impression low-CTR pages; product and category SEO coverage trend.

**Monthly**
Organic sessions and revenue (GA4), technical summary, content performance per article, next month's roadmap. Generated as a document for review, not auto-published.

## 4. Product pipeline: current flow and the gaps

```
Product created or edited in admin
        │
        ▼
ProductLifecycleEvents ──► catalog cache evicted
        │                ──► search index upsert queued
        │                ──► storefront product:{slug} revalidated   (new tonight)
        ▼
(nothing automatic for content)

Staff open /ai/claude-drafts ──► "Submit batch" for chosen products or all
        ▼
Claude Message Batch ──► drafts in ai_generated_content ──► fact checker flags
        ▼
Staff review: Approve / Edit / Reject ──► PIM write + audit log
        ▼
ProductLifecycleEvents (as above)
```

**Gaps, in priority order**

| Gap | Design | Why not built tonight |
|---|---|---|
| A. Batch alt text | A worker job that walks products, sends each product's gallery in one vision call, validates (unique within product, not equal to the name, 40 to 125 chars), writes empty alts directly and existing ones as drafts | It spends provider credit on about 3,400 images. Needs a budget decision and a small evaluation first |
| B. Automatic drafting on product create | An outbox row written in the product transaction; a debounced worker job (10 minutes of quiet) checks completeness, then drafts | Needs a new table and transactional changes in the product write paths. High blast radius |
| C. Version history and one-click rollback | `product_versions` snapshot of all PIM tables before each AI write; `POST /admin/ai/runs/:id/rollback` | Today's audit log records the replaced value per field, which allows manual restore. Full rollback is new work |
| D. Provenance locks | Per-field `source` (manual / ai_draft / ai_approved) and `locked`; the writer refuses manual fields | Not present. Until it exists, AI output stays draft-only, which is the current setting |
| E. Dead-letter view | Failed batch items listed with the reason and a retry button | Failures are logged per request today; there is no dedicated screen |

## 5. Search Console and GA4 (not connected)

Design unchanged from the roadmap: a read-only service account, a weekly worker job that pulls Search Analytics by page and query for the last 28 days into a small table, and findings added to the control center. Owner steps are in GOOGLE_SEARCH_CONSOLE_REPORT.md.

## 6. SEO quality score

**It is a quality-control indicator for staff. It is not a Google ranking score and predicts nothing about rankings.**

Two scores exist today and disagree: `SeoAuditService` (title 25, description 20, schema 20, image 15, canonical 10, robots 10) and the publish-gate `ProductQualityService`. `SeoAuditService` also stores its canonical score in a column named `linkScore` and its robots score in `contentScore`, so stored sub-scores are mislabelled.

**Recommendation:** one transparent rule table, shown as a list of failed checks rather than a bare number. The table is in AUTOMATION_ROADMAP §3 (Identity 15, Facts 25, Media 20, Content 25, SEO 10, Commerce 5). Its design already avoids the two traps in the brief:

- It rewards facts and uniqueness, not length: a description past 150 words earns nothing extra.
- It has no keyword-density check. "Focus keyword in title" is worth 2 points of 100.

Not rebuilt tonight: it changes the publish gate, which decides what staff can put live. That needs your sign-off on the weights.

## 7. Controls an admin has today, and those missing

| Control | Today |
|---|---|
| AI on/off | `AI_ENABLED` and `AI_CLAUDE_ENABLED` (environment variables, not an admin toggle) |
| Spend ceiling | `AI_CLAUDE_BUDGET_USD` (environment variable) |
| Model choice | `CLAUDE_CONTENT_MODEL`, `CLAUDE_VISION_MODEL`, `CLAUDE_JUDGE_MODEL` (environment variables) |
| Review queue | `/ai/claude-drafts` |
| Batch status and manual check | `/ai/claude-drafts` |
| Request log with failures | `/ai` request log |
| Retry failed | Re-submit the products; no single "retry failed" button |
| Version history and rollback | Per-field audit log only |
| Monitoring settings | None |

Moving the first three from environment variables to admin settings is straightforward but changes who can raise the spend ceiling. That is a permissions decision for you.
