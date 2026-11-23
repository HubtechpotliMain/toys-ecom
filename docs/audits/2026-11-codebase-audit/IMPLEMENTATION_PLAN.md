# Implementation Plan

**Date:** 22 Nov 2026

**Status: PROPOSED — nothing has been implemented.** This plan waits for owner approval.

**Priority key:**

| Priority | Meaning |
|---|---|
| **P0** | Critical reliability or security |
| **P1** | High-impact automation, SEO or stability |
| **P2** | Performance, conversion, merchandising |
| **P3** | Advanced or future work |

**Rules for every item:**

- Tests come before merge.
- `pnpm typecheck && pnpm test` stays green.
- Database changes are replayed on PGlite and applied to a copy before production.
- A verified backup is required before any production data change.
- One reviewed commit per item.
- No deploy without CI.

---

## 0. Schedule constraint

The $100 Claude credit expires on **3 Dec 2026**, 11 days away. The plan has two parallel tracks:

- **Track A — security and reliability fixes.** These do not depend on the credits.
- **Track B — the minimum safe path to spend the credits well.** The aim is to generate *drafts* for the whole catalogue before the deadline. Staff can review them afterwards at their own pace.

**Track B deliberately skips** full automation and auto-apply, which come later. Those need provenance and snapshot work that cannot be built and safely tested in 11 days.

---

## 1. Phase 0 — Immediate fixes (Track A, about 2–3 days)

These are quick wins, mostly small, isolated changes.

| # | Pri | Item | Files | Complexity | Business impact | Tests |
|---|---|---|---|---|---|---|
| 0.1 | **P0** | Block client-supplied OAuth `profile` in production, and reject unconfigured providers. Then audit `oauth_identities` for links that never had a code exchange. | `apps/api/src/modules/security/engines/oauth-engine.service.ts:74-110` | S | Closes an account-takeover hole | Unit: profile without code in production → 400; unconfigured provider → 400 |
| 0.2 | **P0** | **Backups.** The owner confirms Railway Postgres backups and PITR status today. Fix `ops-backup.yml`: fail when `DATABASE_URL` is missing; `pg_dump -Fc` encrypted with `age` and uploaded to R2; a verify step using `pg_restore --list`. Replace `backup-database.mjs`. | `.github/workflows/ops-backup.yml`, `apps/api/scripts/ops/backup-database.mjs` | M | Recoverability of the whole business | Workflow run produces an artifact; restore drill into a scratch database |
| 0.3 | **P0** | Neutralise `0081_absurd_speed.sql` with `SELECT 1;`, keeping the tag and `when`. Rebuild the 0081 snapshot. Add a CI test that rejects `DROP TABLE` in journaled migrations unless allow-listed. | `database/drizzle/0081_absurd_speed.sql`, `meta/0081_snapshot.json`, `database/tests/` | S | Prevents a full schema wipe on any fresh database or DR rebuild | The new test; a fresh-database migrate on PGlite |
| 0.4 | P1 | The public PDP returns 404 unless the product is active and published. Wire up `verifyPreviewToken` for admin previews, using a constant-time compare. | `apps/api/src/modules/catalog/catalog.service.ts:961,1091`, `pim/product-view.assembler.ts:51-73`, `plm/governance/product-publishing.service.ts:256` | S | Stops leaks of drafts and unreviewed AI content | API e2e: draft → 404, preview token → 200, published → 200 |
| 0.5 | P1 | Fix the description regex (`/s+/g` → `/\s+/g`). | `apps/web/components/content/CmsPageContent.tsx:39`, `PolicyContent.tsx:23` | XS | Correct policy and CMS snippets in Google | Unit test |
| 0.6 | P1 | Fix the open redirect: allow same-origin relative paths only. | `apps/web/middleware.ts:202-203` | XS | Phishing protection | Unit tests for `//evil`, `https://evil`, `/account` |
| 0.7 | P1 | Exact-prefix `/health` skip in both throttle guards. | `apps/api/src/common/guards/*throttl*`, DB rate-limit guard | XS | Closes a rate-limit bypass | Unit test |
| 0.8 | P3 | Repository cleanup in one reviewed commit: delete the junk 0-byte files (tracked and untracked), `patch_api.js`, `packages/db`, the orphan migrations, and `.swarm/*.db` from git. Fix the tool hook that creates junk files. | root, `apps/*`, `database/`, `.claude` hook | S | Hygiene and supply-chain safety | `git status` clean; CI green |

---

## 2. Track B — Claude content drafts before 3 Dec (days 1–9)

| # | Day | Item | Files | Complexity | Tests |
|---|---|---|---|---|---|
| B1 | 1–2 | `ClaudeProviderAdapter`: no sampling parameters, effort setting, structured output, refusal handling, gateway-owned retries, usage including cache tokens. Plus env config and registration. | `apps/api/src/modules/ai/providers/claude.adapter.ts`, `provider-manager.service.ts`, `config/env.schema.ts`, `config.service.ts`, `apps/api/package.json` (`@anthropic-ai/sdk`) | M | Mocked-SDK unit tests (CLAUDE_API_ARCHITECTURE C1) |
| B2 | 1–3 | Task registry with zod schemas for `product_content_pack` and `image_alt_batch`. JSON-schema output mapping. Gateway zod re-validation. | `ai/tasks/*`, `gateway/gateway.types.ts`, `ai-gateway.service.ts` | M | Valid and invalid fixture tests |
| B3 | 2 | New database prompt versions `product.content_pack.v1` and `image.alt_batch.v1` with the no-invention rules (CLAUDE_API_ARCHITECTURE §2.6), plus a deterministic banned-claims and fact-grounding validator. | migration (prompt seed), `ai/validation/claims.validator.ts` | M | Validator unit tests using real product facts |
| B4 | 2–3 | Cost-accounting fixes, Claude pricing, new log columns. `BudgetGuard` with a $90 hard cap on budget class `content`/`vision`/`judge` until 3 Dec. | `cost/token-pricing.ts`, `ai-gateway.service.ts`, `gateway/budget.guard.ts`, migration | M | Cache hit costs $0; cap blocks requests |
| B5 | 3–4 | `ClaudeBatchRunner` with results keyed by `custom_id`, writing **drafts only** to `ai_generated_content`. Extend `AiContentService.approve` so new content types (selling points, FAQs, long description sections) map to `PimService.upsertContent`. Take a snapshot before each approval. | `ai/jobs/claude-batch.runner.ts`, `ai-job.service.ts`, `services/ai-content.service.ts`, `plm/governance/product-version.service.ts` | M | Mocked batch lifecycle; approve → content written + snapshot taken |
| B6 | 4 | Eval harness, then **run the 20-product comparison** (≈ $5). Two staff blind-rate the outputs. Decide Opus vs Sonnet. | `apps/api/scripts/ai-eval/*` | M | Dry-run with the stub provider |
| B7 | 5–6 | Deploy B1–B5 behind `AI_CLAUDE_ENABLED`. Run the dry-run plan for 750 products, then **the batch backlog into drafts** (≈ $37–69). | — | — | Verified backup first; check counts and spend after the run |
| B8 | 6–9 | Review UI: extend `/bulk-ai-seo` to show the content pack, judge flags and `missing_facts`. Approve one category at a time. | `apps/admin/components/seo/bulk-seo-review.tsx`, admin `/ai` pages | M | Component tests (vitest + jsdom, per the repo recipe) |

**Not in Track B:**
- automatic triggers;
- auto-apply;
- provenance locks.

Because every Track B write is a draft that a person approves, no manual field is overwritten without someone choosing to do it.

**Wizard safety switch, shipped with B1.** Until Phase 1 item 1.3 lands, the wizard's "Generate complete / FAQ / Specs / Title" buttons are disabled through a setting. They write live, without review, and invent specifications (see GAP_ANALYSIS). SEO and alt-text drafts remain available.

---

## 3. Phase 1 — Reliability and automation foundations (weeks 2–5)

| # | Pri | Item | Files | Complexity | Business impact | Tests |
|---|---|---|---|---|---|---|
| 1.1 | P1 | Wrap `replaceMedia`, `replaceSpecifications`, `setProductCollections` and the reorder loops in transactions. | `apps/api/src/modules/pim/pim.repository.ts:277-337,598-602`, `catalog.repository.ts` | S | No more products losing all images or specifications | Failure-injection tests |
| 1.2 | P1 | Per-field provenance and locks (`source`, `locked`, `ai_run_id`, `prompt_version_id`). Full PIM snapshots before AI or bulk writes; full restore; versioning inside a transaction. | migration, `database/src/schema/pim.ts`, `product-version.service.ts`, `plm-governance.repository.ts` | L | Guarantees manual edits survive | Snapshot → write → restore round-trip; locked field never overwritten |
| 1.3 | P1 | `AiContentWriter` with a field allow-list. Retire the live writes in `ProductCompleteService`. Wizard buttons map to single tasks; alt text never overwrites reviewed alt. | `ai/services/product-complete.service.ts:196-268`, new `ai/services/ai-content-writer.ts`, `EnterpriseProductWizard.tsx` ~:1311-1408, `wizard-config.ts` | M | Stops invented specifications and lost SEO edits | Unit plus wizard component tests |
| 1.4 | P1 | Transactional outbox `domain_events` plus the `ProductContentPipeline` (AUTOMATION_ROADMAP §1), debounced. Ships behind a setting, off by default. | new `database/src/schema/events.ts`, `ai/pipeline/*`, `queue.module.ts` | L | New uploads processed automatically | Pipeline integration test with the stub provider; idempotency (same facts → skip) |
| 1.5 | P1 | Product storefront revalidation from lifecycle events, debounced. Pricing and inventory writes emit lifecycle events. Make `REVALIDATE_SECRET` mandatory; drop the JWT fallback and the `?secret=` query parameter. | `pim/product-lifecycle.events.ts`, `pricing.service.ts`, `inventory.service.ts`, `common/storefront-revalidate.ts`, `apps/web/app/api/revalidate/route.ts`, `config.service.ts` | S | Prices and stock correct within seconds | Integration test with a mocked revalidate endpoint |
| 1.6 | P1 | Merchant feed built in the API with one query, cached, regenerated on publish. Add `sale_price`, `additional_image_link`, `item_group_id` and shipping. Alert when the feed count differs from the sitemap count. | `apps/web/app/feed/google-merchant.xml/route.ts`, new API feed endpoint | M | 243 missing products back in Shopping | Count parity test |
| 1.7 | P1 | Real client IP for rate limits: signed forwarded header from `/api/proxy`; render key honoured in `DbRateLimitGuard`. Add `@Throttle` on public AI routes and a customer-AI spend cap. | `apps/web/app/api/proxy/[...path]/route.ts`, `apps/api/src/common/guards/*`, `ai/customer-ai.controller.ts` | M | Checkout and OTP stop failing under traffic; no AI cost abuse | Guard unit tests |
| 1.8 | P1 | Make `API_SIGNING_SECRET` and `FIELD_ENCRYPTION_KEY` mandatory in production. HMAC-sign CI→API calls and use `curl -f`. Require `email_verified` and `state` in OAuth. | `config.service.ts:138-148,482-491`, workflows, `scripts/quality/quality-gate.mjs`, `oauth-engine.service.ts` | M | Alerts and backup records actually arrive | Signed-request e2e |
| 1.9 | P1 | Quality score unification (AUTOMATION_ROADMAP §3), the missing-info report, and the exceptions queue UI. | `plm/governance/product-quality.service.ts`, `pim/product-intelligence.service.ts`, admin `/ai/exceptions` | M | Staff know exactly what data to add | Rule-table unit tests |
| 1.10 | P1 | Duplicate-content detection (`pg_trgm` similarity) in validation and the quality score. | new SQL in the PIM repository | S | Avoid near-identical descriptions across 750 toys | Unit test against fixtures |

---

## 4. Phase 2 — SEO, performance, conversion (weeks 5–9)

| # | Pri | Item | Files | Complexity | Tests |
|---|---|---|---|---|---|
| 2.1 | P2 | Image pipeline completion: blur and pHash near-duplicate checks, mismatch flags, all images in the sitemap, R2 custom domain, Amazon image replaced. | `media-processing.service.ts`, `lib/seo/sitemap.ts`, `next.config.ts` | M | Fixtures |
| 2.2 | P2 | Product JSON-LD: strikethrough price, `OfferShippingDetails`, `ProductGroup`, policy-driven `returnFees`. Either server-render reviews or drop review JSON-LD. | `apps/web/lib/json-ld.ts`, `products/[slug]/page.tsx` | M | Rich Results Test on fixtures |
| 2.3 | P2 | Server-rendered "related toys" links on the PDP. Relations must respect `is_active` and priority. | `components/products/pdp/ProductPageLayout.tsx`, `catalog.repository.ts:1176-1194` | S | HTML snapshot |
| 2.4 | P2 | Rethrow non-404 errors on blog, CMS and policy pages. | `app/(content)/*` | S | Gate unit test |
| 2.5 | P2 | Daily SEO monitor and site monitor (TECHNICAL_SEO_AUDIT §5, AUTOMATION_ROADMAP §6), plus alert routing. | `seo/engines/*`, worker jobs | M | Detects seeded defects |
| 2.6 | P2 | Field Core Web Vitals reporting; slim `CardView` for RSC; CSS menus instead of framer-motion in the header; React Compiler trial. | `apps/web/*`, `performance` module | M | HTML size budget in CI; lab INP |
| 2.7 | P2 | Add the 6 missing GA4 ecommerce events. | `apps/web/lib/analytics/events.ts` | S | dataLayer unit tests |
| 2.8 | P2 | Step-up re-authentication plus actor attribution on refunds and exports; CSP (report-only first); deploy workflows `needs: ci`; real rollback. | payments, returns, orders, analytics controllers; `next.config.ts`; workflows | M | e2e |
| 2.9 | P2 | Schema parity: the 44 indexes, CHECKs, FKs; `lower(slug)` unique index; exact guest order tracking; `lock_timeout` in the boot migrator. | `database/src/schema/*`, migration, `run-migrate.cjs`, `orders.repository.ts` | M | Schema-drift test against a copy of production |

---

## 5. Phase 3 — Intelligence and advanced features (week 10+)

| # | Item | Dependency |
|---|---|---|
| 3.1 | GSC and GA4 ingestion, plus weekly intelligence reports (AUTOMATION_ROADMAP §5) | Owner creates the Google service account |
| 3.2 | Low-CTR rewrite loop: GSC queries feed the `seo_rewrite` AI task, then a 28-day measurement | 3.1 + 1.4 |
| 3.3 | Turn on the automatic pipeline, plus `ai.autoApply = empty_fields_only` | At least 4 weeks of reviewed drafts with a judge agreement rate ≥ 95% |
| 3.4 | AI product classification and collection suggestions (review-only) | 1.4 |
| 3.5 | Rule-based automated merchandising rails; inventory cover report | — |
| 3.6 | Review collection (post-delivery email), then review analysis | Order volume |

---

## 6. Release gate (every phase)

1. CI green: typecheck, lint, unit tests, API integration tests.
2. Database changes replayed on PGlite with production-like seed data, including a run with the "possibly missing" tables dropped (per the migration journal notes).
3. A verified backup no older than 24 hours.
4. Deploy the API first, then check `/v1/health` (version = the commit), then deploy the web app.
5. Post-deploy checks: SEO validator (`pnpm --filter @repo/web seo:validate:prod`) and the feed and sitemap counts.
6. A rollback note in the PR: how to revert the code, and whether the migration is additive (it should always be).

## 7. Effort summary

| Phase | Calendar | Main risk |
|---|---|---|
| Phase 0 | 2–3 days | Owner action needed on backups and Railway access |
| Track B | Days 1–9 | Credit deadline; eval may change the model choice |
| Phase 1 | Weeks 2–5 | The provenance migration touches core PIM tables |
| Phase 2 | Weeks 5–9 | — |
| Phase 3 | Week 10+ | Google access and data volume |
