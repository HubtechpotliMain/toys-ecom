# Existing System Audit — How the Platform Works Today

**Date:** 22 Nov 2026. Read-only. Paths are relative to the repo root; `api/` means `apps/api/src/modules/`.
Diagrams: `CURRENT_ARCHITECTURE.mmd`, `PRODUCT_WORKFLOW.mmd`.

## 0. Correcting the brief

- **The existing AI integration is not only ChatGPT.** It is a multi-provider gateway:
  - **OpenAI** through Chat Completions. `OPENAI_MODEL` defaults to `gpt-4o-mini`, and a code comment says production uses `gpt-6.1-terra` (UNVERIFIED).
  - **Google Gemini**, with three tiers: `gemini-3.5-flash` for content, SEO and bulk work; `gemini-3.6-flash` for chat and vision; and `gemini-3.5-flash-lite` as the last resort.
  - Which provider production actually uses depends on `AI_DEFAULT_PROVIDER` and the `ai_providers` priority rows on Railway, which this audit could not read.
- **A Claude slot already exists but does nothing.** It is the placeholder `UnconfiguredProvider('claude')` in `api/ai/providers/provider-manager.service.ts:35`.
- **Nothing is generated automatically on upload.** All AI generation is started by a staff member clicking a button.

## 1. How a product enters the system

1. **Admin wizard.** `apps/admin/components/products/wizard/EnterpriseProductWizard.tsx` (3,632 lines) has 16 steps, defined in `wizard-config.ts:7-24`: template → basic → media → attributes → variants → pricing → inventory → content → specifications → compliance → gifting → seo → discovery → preview → review → approval.
2. **Create.** The wizard's `createProduct` (`:938-969`) calls `POST /v1/admin/plm/products`, which is handled by `PlmController.createDraftProduct` (`api/plm/plm.controller.ts:74`).
3. **Other entry routes:**
   - The legacy `POST /v1/admin/products` (`CatalogService.createProduct`, `api/catalog/catalog.service.ts:1137`). It **defaults to `isActive: true`**, so the product goes live immediately.
   - CSV import: `POST admin/plm/import` → `map` → `preview` → `execute`, handled by `ImportExportService`. Imported products are created through the same legacy path, so they also go live without approval.

## 2. Which functions process it

1. `PlmService.createDraftProduct` (`api/plm/plm.service.ts:297`) runs these steps:
   - `sanitizeWizardProductData` (`api/plm/product-write.utils.ts:64-162`): applies a whitelist, trims fields, parses money and checks UUIDs; MRP must be ≥ price.
   - `assertSubcategoryBelongsToCategory`.
   - `slugify`, or `reuseOwnDraftBySlug` to keep the call idempotent.
2. `PlmRepository.createDraftProductAtomic` (`api/plm/plm.repository.ts:998`) runs **one transaction** that creates the product, its default variant (SKU `<slug>-DEFAULT`), the inventory row and the `product_drafts` row.
3. `CatalogService.notifyProductCreated` (`catalog.service.ts:1162`) then clears the cache and syncs search. Both are fire-and-forget.
4. **Each later wizard step saves separately.** The basic step alone makes about 6 HTTP calls (`:986-1040`).
   - `PlmService.upsertDraft` → `syncCatalogFromWizard` (`plm.service.ts:378-432`) → `CatalogService.updateProduct`.
   - `PimService.*` (`api/pim/pim.service.ts`) handles content, SEO, specifications, media, attributes, collections and search metadata.

## 3. How product information is stored

- **Core tables:**
  - `products` and `product_variants` in `database/src/schema/catalog.ts`.
  - PIM extension tables in `pim.ts`: `product_seo`, `product_content`, `product_attribute_values`, `product_compliance`, `product_media`, `product_search_meta`, `product_intelligence`.
- **Governance tables** in `governance.ts`: `product_versions`, `product_workflow_events`, `bulk_operations`.
- **`PimDualWriteService`** (`api/pim/pim-dual-write.service.ts`) mirrors `product_seo` into `products.meta_*`, and `product_content` into `products.pdp_content`. Its errors are swallowed.
- The full table-level analysis is in DATABASE_AUDIT.md.

## 4. How the AI providers are called

All calls flow through these layers:

1. **Facade** — `SeoAiService`, `ProductCompleteService`, `ProductAiService`, `ImageAiService`, and the marketing, translation and customer services.
2. **`AiGatewayService.complete`** (`api/ai/gateway/ai-gateway.service.ts`) does the following, in order:
   - waits on the concurrency gate;
   - checks the `AI_ENABLED` kill switch;
   - `prepareRequest` (`:222-390`): loads the production prompt version from the database, interpolates `{{var}}` placeholders, runs injection heuristics, routes the model and hashes the request;
   - checks the Redis response cache;
   - `completeWithFailover` (`:392-504`): orders providers with `buildProviderOrder` (`providers/failover.utils.ts:87-111`), applies the per-provider circuit breaker, retries up to `AI_MAX_RETRIES` times (default 2) with jittered exponential backoff, and classifies errors with `classifyAiError`;
   - `finalizeSuccess` (`:545-633`): parses JSON with `parseAiJson`, estimates cost from `cost/token-pricing.ts`, writes the cache and inserts an `ai_request_logs` row.
3. **Adapters:**
   - `openai.adapter.ts`: `chat.completions.create`, 60 s timeout, `response_format: json_object`, images sent as `image_url` with `detail: low`.
   - `gemini.adapter.ts`: `generateContent`, `responseMimeType: application/json`, `thinkingBudget: 0`, plus an internal model fallback chain.
- **What is missing:** JSON-schema or zod validation of results, and spend budgets.

## 5. How SEO content is generated

- **Single product.** `POST admin/ai/services/seo/product-meta` → `SeoAiService.generateProductMeta`.
  - Prompt: the database prompt `seo.product_meta`, with an inline fallback at `seo-ai.service.ts:91-116`.
  - Output: a **draft** in `ai_generated_content`, which a person approves via `AiContentService.approve` (`services/ai-content.service.ts:26-106`). Approval then calls `PimService.upsertSeo`.
- **Bulk.** `SeoCatalogService.planBulk` / `startBulk` (`services/seo-catalog.service.ts`) plans up to 500 products and processes them in chunks of 25. It produces drafts only, which are reviewed at `/bulk-ai-seo`.
- **"Generate complete".** `ProductCompleteService.generateComplete` (`services/product-complete.service.ts`) uses the database prompt `product.writer`.
  - **It writes live, without review** (✅ verified at `:196-268`):
    - content sections;
    - specifications, using a destructive replace;
    - SEO, with null values for any fields the model left out;
    - search keywords;
    - alt text for images that have none.
  - Only the name, short description and description go to drafts.
  - The prompt asks the model for safety, warranty and "what's included" text and specifications, **with no instruction not to invent them**.
  - In the wizard, the buttons "Generate FAQ", "Suggest Specs", "Suggest Attributes" and "Improve Title" all run this same full job (`EnterpriseProductWizard.tsx` ~`:1311-1329`).

## 6. How image information is handled

- **Upload:**
  - `POST admin/media/upload`: multipart, up to 50 MB, with a magic-byte check. Handled by `MediaService.uploadViaApi`.
  - The alternative presign → commit route has **no** magic-byte check, and it trusts the `publicUrl` and `sha256` the client sends.
  - Files are stored in Cloudflare R2 under `uploads/…`, with immutable cache headers.
- **Processing.** The `media-process` queue runs `MediaProcessingService.processImage` (`api/media/media-processing.service.ts:110-188`) using sharp. It records dimensions and a pHash, and produces thumbnail (150), small (320), medium (640) and large (1280) sizes, plus WebP and AVIF at 1280 and a blur placeholder.
  - Errors are swallowed and the job is never retried.
- **Duplicates.** Only an exact sha256 match is flagged, and only as metadata. There is no near-duplicate search.
- **Alt text** lives in `media_assets.alt_text`, which is global per asset, and in the legacy `product_images.alt`.
  - AI alt text: `ImageAiService.generateProductAlt` sends the **actual image** to a vision model. Its prompt is the only one with a strong no-invention rule (`services/image-ai.service.ts:37`).
  - The wizard's alt-text button overwrites every existing alt text.
- **Order and roles.** `product_media` stores a role (thumbnail, gallery, …) and a sort order. `pim/media-resolver.ts:69-141` resolves the thumbnail and primary image.

## 7. How content is saved to PostgreSQL

- **Pattern.** Drizzle repositories injected through the `DRIZZLE` token. Transactions wrap product creation, variant generation, pricing, discovery and several commerce flows.
- **Not transactional** (✅ verified):
  - `PimRepository.replaceMedia` and `replaceSpecifications` delete the old rows, then insert the new ones (`api/pim/pim.repository.ts:277-324`).
  - The publish chain.
  - Multi-call wizard saves.
- **Constraint errors** are mapped to field-level 400/409 responses by `translateProductWriteError`.

## 8. How product information reaches the frontend

1. The storefront page `apps/web/app/(shop)/products/[slug]/page.tsx` (ISR 60 s) calls `catalogApi.getProduct`. The Next fetch cache keeps the response for 300 s under tags `product` and `product:{slug}`.
2. That calls `GET /v1/products/:slugOrId` (CDN `s-maxage=300`).
3. `CatalogService.getProduct` checks `CatalogCacheService` (`pdp:` key, 60 s), then calls `buildPublicPdp` (`catalog.service.ts:961`).
4. `buildPublicPdp` uses `ProductViewAssembler.assembleBySlugOrId` (`api/pim/product-view.assembler.ts:51`) and `toPDPView`, then adds relation cards, reviews and coupons.
- **⚠ The assembler filters only `deleted_at`.** Draft and unpublished products resolve publicly (✅ verified).
- **Search.** `SearchSyncPublisherService` feeds the `search-sync` queue, which updates Meilisearch. Production may still be on the Postgres fallback; check `/v1/search/health`.

## 9. How updates trigger regeneration

- `ProductLifecycleEvents.emit` (`api/pim/product-lifecycle.events.ts:53`) runs on every PIM write and is fire-and-forget. It does two things:
  - clears the catalog cache (the whole namespace);
  - syncs search.
- **What updates do not trigger:**
  - **Storefront revalidation for products.** It is wired only for taxonomy and CMS.
  - Any event from pricing or stock writes.
  - **Any AI regeneration.** There are no `@OnEvent` or `@Cron` handlers in the AI module.
  - Sitemap queue entries for product writes.
- The quality score `ProductIntelligenceService.compute` is recalculated after PIM writes. It is informational only.

## 10. How errors are handled

- **HTTP.** A global `HttpExceptionFilter` logs every error and sends anything ≥ 500 to Sentry when `SENTRY_DSN` is set.
- **AI:**
  - Errors are classified as rate_limit, quota, billing, auth, model_not_found, invalid or timeout. Each class leads to a retry, a failover or a tripped breaker.
  - Invalid JSON produces a `BadRequestException`, and the services then retry once with an inline prompt, which doubles the cost.
  - The error log's correlation id does not match the request's.
- **Jobs.** BullMQ retries 3 times by default with exponential backoff and keeps the last 100 failures. **There is no dead-letter queue.** The `ai_jobs` table has a `dead_letter` status. Startup recovery re-dispatches orphaned jobs.
- **Side effects** — cache clears, search sync, dual-write and intelligence — log a warning and never fail the write. `void intelligence.compute()` has no `.catch()`.
- **Silent failures found:**
  - The Ops Backup workflow reports success while skipping the database dump.
  - CI→API alerts are rejected with 401 and hidden by `curl` without `-f`.
  - Media processing failures are never retried.

## 11. Strengths to preserve

- A provider-independent gateway with database-versioned prompts, failover, a circuit breaker, a kill switch, request logs and a job system.
- A draft-and-approve review queue for SEO, with a bulk planner.
- Vision-based alt text with a good no-invention prompt.
- A transactional product create; publish gates driven by quality score and validation; version snapshots.
- A strong SEO foundation: real 404s, canonical logic, thin-page gating, a sitemap index, rich JSON-LD.
- A solid security baseline: admin session binding, HMAC-verified webhooks, no SQL injection found.
