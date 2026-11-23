# Gap Analysis

**Date:** 22 Nov 2026

**Legend:**

| Label | Meaning |
|---|---|
| **DONE** | Already implemented |
| **IMPROVE** | Implemented but needs improvement |
| **PARTIAL** | Partially implemented |
| **MISSING** | Not implemented |
| **INVESTIGATE** | Needs further investigation (depends on production config or data this audit could not read) |

Every MISSING item was searched for in the code before being classified (grep across `apps/` and `database/`).

---

## 1. Product intelligence

| Feature | Status | Evidence | Gap | Priority |
|---|---|---|---|---|
| Automatic SEO generation | **PARTIAL** | `SeoAiService.generateProductMeta`, bulk planner `seo-catalog.service.ts`, review queue `/bulk-ai-seo` | Manual trigger only; nothing runs on product create or update. No schema validation. | P1 |
| Product title optimisation | **PARTIAL** | The wizard has an "improve_title" action, but it runs the full Product Complete job (`EnterpriseProductWizard.tsx` ~:1318) | There is no dedicated title task, and it overwrites other sections. | P1 |
| Short descriptions | **IMPROVE** | `ProductCompleteService` → `ai_generated_content` draft | Uses a weak prompt with no fact grounding. | P1 |
| Long descriptions | **IMPROVE** | Same as above, plus live `product_content` sections | Live writes, no review. | P1 |
| Product specifications | **IMPROVE** (risky) | `product.writer` prompt asks for specs; `replaceSpecifications` overwrites all specs (`product-complete.service.ts:202-211`) | The AI **invents specs**. They should be extracted only from supplier data and be suggestion-only. | **P0** for the compliance risk |
| FAQs | **PARTIAL** | AI FAQs land in `product_content` `faqs`; `seo_faqs` table; FAQPage JSON-LD | No grounding, no review, and the "Generate FAQ" button reruns everything. | P1 |
| Image alt text | **IMPROVE** | Vision alt via `ImageAiService.generateProductAlt` (good prompt). Stored alt is missing on almost all images (register: 1,978 of 1,982). | The wizard overwrites reviewed alt text, and there is no bulk run. | P1 |
| Product classification | **MISSING** | `product_classifications` table exists (`catalog.ts:178`); no AI classifier or prompt (agent grep) | Suggest category, subcategory, interests and occasion with confidence scores, review-only. | P2 |
| Collection recommendations | **PARTIAL** | `cx/engines/smart-collection-engine.service.ts`; manual collections | There is no "suggest collections for this product". | P2 |
| Related products | **DONE** | `ProductRelationshipService` rule strategies (category, brand, age, price, co-purchase) + fallbacks (`catalog.repository.ts:1176-1194`) | Ignores `is_active` and priority. `regenerateAll` runs synchronously in HTTP. Related links are not in the server HTML. | P2 |
| Duplicate content detection | **MISSING** | No similarity check on descriptions; only an exact sha256 match on images | Use `pg_trgm` similarity across descriptions and titles (the extension is installed). | P1 |
| Missing product information detection | **PARTIAL** | `ProductQualityService.evaluate` (14 checks), `ProductValidationService.validate`, `product_intelligence` | No report of *which facts are missing for content generation* (age, material, dimensions, brand, GTIN). Catalog rules are not enforced. | P1 |
| Product quality scoring | **IMPROVE** | Weighted score (`product-quality.service.ts:15-91`) + intelligence score (`product-intelligence.service.ts`) | Two scores that disagree. Images are double-counted. The section key `whats_included` doesn't match the data key `box_contents`. Stock is ignored. AUTOMATION_ROADMAP §3 proposes one transparent score. | P1 |

## 2. Technical SEO

| Feature | Status | Evidence / gap | Priority |
|---|---|---|---|
| Dynamic metadata | **DONE** | `lib/seo-engine.ts:346-503`. The CMS/policy description regex bug strips the letter "s". | P1 (bug) |
| Product schema | **IMPROVE** | `lib/json-ld.ts:162-295`. Missing: MRP strikethrough, shipping details, ProductGroup for variants; `returnFees` is hard-coded. | P2 |
| Organization schema | **IMPROVE** | `OnlineStore` with GSTIN and address. `sameAs` is empty. | P3 |
| Breadcrumb schema | **DONE** | `components/common/Breadcrumbs.tsx:24-33` | — |
| Canonical tags | **DONE** | Self, facet and pagination canonicals; www, lowercase and no-slash enforced. The admin override is dead code. | P3 |
| XML sitemap | **IMPROVE** | Index plus 7 children, thin-page gated. Rebuilt on every request; `lastmod` is the render time. | P2 |
| Robots.txt | **DONE** | `app/robots.ts` matches what is live. | — |
| Internal linking | **PARTIAL** | Category SEO footer, mega menu, breadcrumbs. **The PDP has 0 server-rendered product links.** | P2 |
| Pagination | **DONE** | Real `?page=N` links with `rel=next/prev`. | — |
| Image SEO | **PARTIAL** | `next/image`, AVIF/WebP. Alt text is missing; the `r2.dev` host; thumbnails only in the sitemap. | P1 |
| Indexing controls | **IMPROVE** | Thin-page gating is good. **Draft and unpublished products are publicly reachable.** | P1 |
| Redirect handling | **DONE** | Static plus DB-driven 301s with slug history. | — |
| Duplicate URLs | **DONE** | Lowercase and legacy-query 308s, direct `/category-isr` returns 404. | — |
| Merchant feed | **IMPROVE** | Stale (506 of 749 products) and missing attributes. | P1 |
| GSC / GA4 integration | **MISSING** | No server-side Google API code. Client GA4 is missing six funnel events. | P2 |

## 3. Website performance

| Feature | Status | Evidence / gap | Priority |
|---|---|---|---|
| Core Web Vitals monitoring | **PARTIAL** | `WebVitalsReporter` + client-error ingestion; no p75 field reporting | P1 |
| LCP | **IMPROVE** | Lab 2.4–3.2 s on mobile slow 4G; hero and PDP image prioritised | P2 |
| INP | **INVESTIGATE** | No field data; lab TBT 3.8 s on home | P1 |
| CLS | **DONE** | 0.000 in lab | — |
| Database query performance | **IMPROVE** | Fine at the current size. Missing a `lower(slug)` index; search OR-chain; `SELECT *` | P2 |
| Server response times | **IMPROVE** | Regions aligned (`sin1` + Singapore). Product revalidation is missing. | P2 |
| Image loading | **DONE** | `priority`/`sizes` correct; lazy below the fold | — |
| Caching | **IMPROVE** | L1 + Redis + CDN + ISR. Invalidation is too coarse; there is no product revalidation. | P2 |
| Bundle size / unnecessary JS | **IMPROVE** | framer-motion in global chrome; 606 KB home HTML; React Compiler off | P2 |
| Mobile performance | **INVESTIGATE** | Needs field data (PERF-1) | P1 |

## 4. E-commerce experience

| Feature | Status | Evidence / gap | Priority |
|---|---|---|---|
| Product page quality | **DONE** (content thin) | Gallery, variants, MRP and discount, pincode delivery estimate, trust strip, FAQs, sticky bar. Content depth depends on product data. | P1 (content) |
| Collection page quality | **IMPROVE** | Filters, sort, load-more, SEO footer. Intro copy depends on admin input. | P2 |
| Product discovery | **DONE** | Discovery dimensions, explore pages, mega menu, mobile discovery grid | — |
| Search | **IMPROVE** | Meili rebuilt in Oct 2026 with a Postgres fallback; confirm production uses Meili | P2 |
| Search suggestions | **DONE** | `hooks/use-search-suggestions.ts` (debounced, grouped, keyboard navigation) | — |
| Intelligent (natural-language) search | **PARTIAL** | `POST search/ai` (Gemini NL intent), unthrottled | P2 |
| Filtering | **DONE** | Brand, age, price, discount, stock | — |
| Cart | **DONE** | Zustand persistence + server sync + merge on login + saved for later | — |
| Related / frequently bought together / recently viewed | **DONE** | FBT section, co-purchase rollups, `RecentlyViewedTracker` | — |
| Product comparison | **DONE** | `/compare` utility page (noindex) | — |
| Trust elements | **DONE** | Honest badges (Oct 2026), policies, return policy JSON-LD; 0 reviews exist | P2 (reviews) |
| Mobile conversion | **PARTIAL** | Bottom nav, sticky bar, mobile checkout bar; funnel not measured | P2 |
| Checkout friction | **IMPROVE** | Inline OTP, Cashfree modal, COD. Guest rate limits are shared per Vercel IP (SEC-3). | P1 |
| Customer feedback analysis | **MISSING** | 0 reviews; no analysis code | P3 |
| Inventory insights | **INVESTIGATE** | WMS and inventory modules exist; no insight reporting found | P3 |
| Conversion funnel monitoring | **PARTIAL** | GA4 events missing `view_item_list`, `select_item`, `remove_from_cart`, `view_cart`, `add_shipping_info`, `add_to_wishlist` | P2 |
| Product performance scoring | **PARTIAL** | `trending_score`, `popularity_score`, product-analytics module, bestseller logic | P2 |
| Automated merchandising | **MISSING** | Manual homepage rails and collections | P3 |

## 5. AI automation

| Feature | Status | Evidence / gap | Priority |
|---|---|---|---|
| Event-driven workflows | **MISSING** (for AI) | `ProductLifecycleEvents.emit` exists (`product-lifecycle.events.ts:53`), but no AI consumer, no outbox, and no `@OnEvent` | P1 |
| Product update detection | **PARTIAL** | `unpublished_changes` dirty flag; PIM writes never set it; `publishNow` re-sets it | P1 |
| Scheduled audits | **PARTIAL** | Repeatable BullMQ jobs exist (SEO drain, search reconcile); no AI or SEO quality audit | P2 |
| Retry systems | **DONE** | Gateway retries + breaker; BullMQ attempts; AI job retries | — |
| Background processing | **DONE** | BullMQ + worker service + in-process fallback | — |
| Bulk processing | **IMPROVE** | Bulk SEO planner (500 cap, chunks of 25); no Batch API; no array caps on endpoints | P1 |
| AI quality evaluation | **MISSING** | No eval harness, no judge, no schema validation | P1 |
| Model fallback | **DONE** | `buildProviderOrder`, circuit breaker, Gemini model chain | — |
| Cost management | **IMPROVE** | Per-request token and cost logs, but cache hits are counted at full cost, retries are not costed, there is no budget cap, and the rollup is manual | **P1** before Claude |
| Human exception handling | **IMPROVE** | Draft review queue exists; Product Complete bypasses it; no "needs human" queue for missing facts | P1 |
| Dead-letter queues | **PARTIAL** | `ai_jobs.dead_letter` status only; BullMQ has no DLQ | P2 |
| Idempotency | **PARTIAL** | One active product_complete job per product; atomic claim; no idempotency keys; cancellation doesn't stick | P2 |
| Monitoring dashboard / alerts | **PARTIAL** | Admin `/ai`, `/ops`, SEO control center; CI alerts are rejected (401); WhatsApp queue is never consumed | P1 |

## 6. Security

| Feature | Status | Evidence / gap | Priority |
|---|---|---|---|
| API key protection | **DONE** | Server-only keys; no tracked `.env` | — |
| Database security | **PARTIAL** | Parameterised queries; **no working backup**; plaintext PII; no log retention | **P0** (backup) |
| Input validation | **DONE** (gaps) | Global whitelist pipe; `Record<string,unknown>` bodies bypass it | P2 |
| Authentication | **IMPROVE** | **OAuth account takeover (SEC-1)**; unverified email linking; no `state` check | **P0** |
| Authorization | **DONE** | No IDOR found; permissions resolved from the database; step-up missing on refunds and exports | P2 |
| Rate limiting | **IMPROVE** | Effectively global per Vercel IP; `/health` bypass; public AI endpoints unthrottled | P1 |
| Webhook verification | **DONE** | Cashfree HMAC + replay window + dedupe; Shiprocket constant-time token | — |
| SQL injection prevention | **DONE** | All `sql.raw` uses whitelisted | — |
| Customer data protection | **PARTIAL** | PII in logs (query strings, email stub); AI logs store chat with no retention | P2 |

## 7. Infrastructure decisions

| Question | Answer |
|---|---|
| Background queues? | **Already have them.** BullMQ on Redis, with a worker service. Reuse them. |
| Event-driven architecture? | **Yes, lightweight.** Add a transactional outbox table (`domain_events`) written in the same transaction as product writes, drained by the worker. No Kafka or extra services. |
| Scheduled jobs? | **Already have them** (BullMQ repeatables). Move the remaining `setInterval` loops into them. |
| Workflow automation (n8n)? | **Not recommended now.** Every step needs typed access to PIM, provenance and snapshots, so the logic belongs in the NestJS worker where it is tested and transactional. n8n would add a second system holding production credentials. Revisit only for non-core integrations, such as Slack digests, if staff want to edit them without deploys. |
| Webhook processing? | Already handled (Cashfree, Shiprocket). No change. |
| Idempotency? | Add idempotency keys per `(product_id, task_key, input_hash)`, so the same unchanged facts are never regenerated or re-billed. |
| Database job tracking? | Already have `ai_jobs`, `bulk_operations` and `search_sync_queue`. Add `ai_runs` per product pipeline run. |
| Monitoring dashboard and alerts? | Extend the existing admin `/ai` and SEO control center. Fix CI signing so alerts arrive. Add a daily digest email. |
| Dead-letter queues? | Add a `failed` terminal status plus an admin "Exceptions" list. A separate DLQ queue is unnecessary at this scale. |
