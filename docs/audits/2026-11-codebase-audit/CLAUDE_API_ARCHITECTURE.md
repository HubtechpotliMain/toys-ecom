# Claude API Architecture

**Date:** 22 Nov 2026.

**Principle:** extend the gateway that already exists, do not rebuild it. `apps/api/src/modules/ai` already has most of what a model-independent AI service needs. What it lacks is a Claude adapter, schema-validated output, accurate cost accounting, budgets and batch support.

Model facts and prices below come from Anthropic's current published API rates, cached 3 Nov 2026. Re-check them on the pricing page before committing a budget.

---

## 1. What already exists (keep it)

| Requirement | Status today | Where |
|---|---|---|
| Centralised integration, app logic separated from provider | **Already implemented** | `AiGatewayService` (`gateway/ai-gateway.service.ts`) → `ProviderManagerService` → `AiProviderAdapter` interface (`gateway/gateway.types.ts`) |
| Model selection | Implemented, Gemini-specific | `config/model-router.ts` (`resolveGeminiTier`), `providers/model-compat.ts` |
| Prompt management + versioning | **Already implemented** | `ai_prompt_templates` / `ai_prompt_versions` (`database/src/schema/ai.ts:175-216`), `prompts/prompt.service.ts` (draft→testing→production→archived, compare, rollback, test) |
| Request logging, token tracking | Implemented; cost accounting is wrong | `ai_request_logs` (`schema/ai.ts:218-253`), `finalizeSuccess` (`ai-gateway.service.ts:545-633`) |
| Retry, timeout, error classification, failover | Implemented | `failover.utils.ts` (`classifyAiError`, `buildProviderOrder`, backoff), `ai-circuit-breaker.ts` |
| Concurrency control | Implemented, per process | `ai-concurrency.gate.ts` (`AI_MAX_CONCURRENT` 12) |
| Background jobs | Implemented | `jobs/ai-job.service.ts`, `ai_jobs` table, BullMQ queue `ai` |
| Human review queue | Implemented, but bypassed by Product Complete | `ai_generated_content` + `services/ai-content.service.ts` |
| Kill switch | Implemented, but `stream()` bypasses it | `AI_ENABLED` |
| Claude adapter | **Placeholder only** | `UnconfiguredProvider('claude')` (`providers/provider-manager.service.ts:35`); seed row `claude-sonnet-4-20250514` (`0027_ai_platform_foundation.sql:101`) |
| Structured JSON with schema validation | **Not implemented** | Only `parseAiJson` brace-scanning and `as` casts. No zod anywhere in `modules/ai`. |
| Cost per model (Claude), cache-token pricing, batch pricing | **Not implemented** | `cost/token-pricing.ts` lists only OpenAI and Gemini. Unknown models are priced as Gemini. |
| Budgets / spend caps | **Not implemented** | — |
| Batch API | **Not implemented** | — |
| Prompt caching (provider-side) | **Not implemented** | The Redis response cache exists. That is a different feature, and it causes stale "regenerate" results. |

---

## 2. Target design

```mermaid
flowchart LR
  subgraph App["Business services (unchanged callers)"]
    PCP["ProductContentPipeline (new)"]
    SEO[SeoAiService]
    IMG[ImageAiService]
    CX[Customer AI]
  end
  subgraph GW["AiGatewayService (extended)"]
    TR["TaskRegistry<br/>(task → schema, prompt slug,<br/>model policy, budget class)"]
    BUD["BudgetGuard<br/>(daily/monthly caps)"]
    VAL["Schema validation (zod)<br/>+ deterministic fact checks"]
    LOG["ai_request_logs<br/>(+ cache tokens, batch flag)"]
  end
  PCP --> GW
  SEO --> GW
  IMG --> GW
  CX --> GW
  GW --> PM[ProviderManagerService]
  PM --> CL["ClaudeProviderAdapter (new)<br/>@anthropic-ai/sdk"]
  PM --> OA[OpenAiProviderAdapter]
  PM --> GE[GeminiProviderAdapter]
  GW --> BATCH["ClaudeBatchRunner (new)<br/>Message Batches API"]
```

### 2.1 Task registry: model-independent contract

Add `apps/api/src/modules/ai/tasks/`. Each task is one typed definition:

```ts
// tasks/task.types.ts (proposed)
export interface AiTaskDefinition<I, O> {
  key: 'product_content_pack' | 'image_alt_batch' | 'content_fact_check' | 'missing_info_report' | ...;
  promptSlug: string;                 // ai_prompt_templates.slug — prompt text stays in DB, versioned
  input: z.ZodType<I>;                // validated BEFORE calling a model
  output: z.ZodType<O>;               // validated AFTER — single source for JSON schema
  modelPolicy: { primary: ModelRef; fallbacks: ModelRef[] };   // e.g. claude:opus-5-5 → openai → gemini
  effort?: 'low' | 'medium' | 'high'; // Claude/OpenAI reasoning control; ignored by others
  budgetClass: 'content' | 'vision' | 'judge' | 'customer';
  writableFields: readonly string[];  // allow-list enforced by the writer, not the model
}
```

- The **zod output schema** is converted to JSON Schema once.
- Each adapter maps that JSON Schema to its provider's constrained-output feature:
  - Claude: `output_config.format` (JSON schema), or `client.messages.parse()`;
  - OpenAI: `response_format: {type:'json_schema', strict:true}`;
  - Gemini: `responseSchema`.
- **Every** result is still re-validated with zod in the gateway. A provider-side guarantee is not trusted as the only check.
- `AiCompletionInput` gains one optional field, `jsonSchema?: Record<string, unknown>`. Existing callers keep working unchanged.

### 2.2 ClaudeProviderAdapter

New file: `providers/claude.adapter.ts`, implementing the existing `AiProviderAdapter` interface.

| Concern | Decision |
|---|---|
| SDK | `@anthropic-ai/sdk` (official TypeScript SDK) via `client.messages.create`. No OpenAI-compatible shims. |
| Models | `claude-opus-5-5` (content), `claude-sonnet-5-5` (vision, judge, fallback), `claude-haiku-5-5` (cheap classification). Model IDs come from env (`CLAUDE_CONTENT_MODEL`, `CLAUDE_VISION_MODEL`, `CLAUDE_JUDGE_MODEL`), never hard-coded in services. |
| Sampling params | **Do not send `temperature`/`top_p`.** Current Claude models reject them with a 400. The adapter must drop the gateway's `temperature: 0.2`. |
| Reasoning | Opus 5.5 always thinks, and `thinking: disabled` returns 400. Control depth with `output_config.effort`. Default is `medium`; use `high` for the content pack. |
| Output | `output_config.format` with the task's JSON schema. Check `stop_reason`: `refusal` → classify as non-retryable and fail over; `max_tokens` → retry once with a larger cap. |
| Refusal fallback | For synchronous Opus 5.5 calls, enable the server-side fallback (`fallbacks: "default"` with beta `server-side-fallback-2026-07-01`). The Batches API rejects this parameter, so a batch refusal is retried via the gateway's own failover. |
| Prompt caching | The system prompt (brand voice, rules, banned claims, output rules, about 2–3K tokens) is a **frozen** block with `cache_control: {type:'ephemeral'}`. Product facts come after the breakpoint. No timestamps or IDs in the cached prefix. Verify with `usage.cache_read_input_tokens > 0`. |
| Vision | `{type:'image', source:{type:'url', url}}` for R2 URLs, using the 1280 px `variants/` rendition, not the original. |
| Timeouts / retries | SDK `timeout` 120 s and `maxRetries: 0`, so the **gateway** owns retries. This avoids the stacked retries seen with OpenAI. Map `Anthropic.RateLimitError` to `rate_limit` (respect `retry-after`), `APIConnectionError` and 5xx/529 to retryable, and 400/401/403/404 to permanent. |
| Usage | Record `input_tokens`, `output_tokens`, `cache_creation_input_tokens`, `cache_read_input_tokens` and the batch flag. Cost is computed from those (see §2.5). |
| Config | `ANTHROPIC_API_KEY` (Railway API + worker only); `isConfigured()` = key present; register in `ProviderManagerService`; enable the existing `ai_providers` row `claude`. |

### 2.3 Model routing

| Task | Primary | Fallback chain | Why |
|---|---|---|---|
| Product content pack (SEO title, meta description, short + long description, selling points, FAQs) | **Opus 5.5, effort `high`** | Sonnet 5.5 → current OpenAI model → Gemini fast | Customer-facing copy across ~750 similar toys: tone, non-repetition and rule-following matter most. Pick the final model with the eval (§4). If Sonnet scores the same, switch and halve the cost. |
| Image understanding + alt text | **Sonnet 5.5** | Opus 5.5 → Gemini smart | Short descriptive output. Sonnet's vision quality is close to Opus at half the price. |
| Fact-check judge ("is every claim supported by the source facts?") | **Sonnet 5.5, effort `low`** | Haiku 5.5 | Must use a different model from the writer, to reduce self-agreement bias. |
| Missing-information report | **Deterministic code first**; Haiku 5.5 only to phrase the report | — | Field presence is a database query, not an LLM job. |
| Duplicate content detection | **Deterministic** (trigram/shingle similarity on Postgres `pg_trgm`, already installed) | — | Cheaper, repeatable and explainable. |
| Customer chat, gift finder, NL search | **Keep current Gemini routing** | — | Latency- and volume-sensitive. Out of scope for the promotional credits. |
| SEO monitoring, broken links, schema validation | **No LLM** | — | Deterministic checks only (TECHNICAL_SEO_AUDIT §5). |

### 2.4 Batch API for the backlog

New file: `jobs/claude-batch.runner.ts`, used by `AiJobService` when the job type is `bulk_product_content`.

1. Build one request per product, with `custom_id = productId:taskKey:promptVersionId`. Every request carries the identical cached system prompt.
2. Call `client.messages.batches.create` and store the `batch_id` on `ai_jobs.metadata`.
3. Poll `batches.retrieve` every 5 minutes from the existing worker, then stream `batches.results` and **key results by `custom_id`, never by position**.
4. For each `succeeded` result: zod-validate → deterministic checks → judge (also batched) → write a **draft** (§3).
5. For `errored`/`expired` results: requeue once via the synchronous path.
6. Cost is 50% of the standard rate on every token. Cache hits inside a batch are best-effort, so the budget assumes none.

### 2.5 Cost tracking and budgets

- **Pricing table:** `cost/token-pricing.ts` becomes `{ input, output, cacheWrite5m, cacheRead, batchMultiplier }` per model, loaded from a settings row so prices can change without a deploy. Current Claude rates in USD per million tokens:

| Model | Input | Output | Cache read |
|---|---|---|---|
| Opus 5.5 | 4 | 20 | 0.20 |
| Sonnet 5.5 | 2 | 10 | 0.10 |
| Haiku 5.5 | 0.10 | 0.50 | — |

  Cache writes cost 1.25× the input price, and batch requests cost 0.5×.
- **Cost-logging bugs to fix:**
  - log cache hits at $0 (`ai-gateway.service.ts:528`);
  - log tokens for invalid-JSON responses and failed retries (`:567`);
  - fail closed on unknown models instead of pricing them at Gemini rates (`token-pricing.ts:24`).
- **New columns** on `ai_request_logs`: `cache_read_tokens`, `cache_write_tokens`, `is_batch`, `task_key`, `product_id`.
- **BudgetGuard:** check before every request against `ai_budget_limits(scope, period, usd_limit)`. Scopes are global, per budget class and per admin. Raise an alert at 80%; block at 100%, except for budget class `customer`, which degrades to Gemini. Start with a `$100 promotional` limit that expires on 3 Dec 2026, plus a monthly limit afterwards.
- **Daily rollup:** schedule `rollupCostDaily` on the worker; it is manual today.

### 2.6 Prompt management for Claude

- Keep the DB prompt tables. Add `output_schema_key`, `effort` and `model_policy` to `ai_prompt_versions`.
- Move the four hard-coded inline fallback prompts into the DB:
  - `seo-ai.service.ts:91-116`
  - `product-ai.service.ts:25-37`
  - `product-complete.service.ts:109-112`
  - `image-ai.service.ts:31-40`
- Delete the dead templates in `prompts/templates/pim-prompts.ts:60-95`.
- Fix the rollback-of-a-draft bug (`prompt.service.ts:249-254`).
- **The new prompt `product.content_pack.v1` must state these rules:**
  - Use only the facts in `<product_facts>`.
  - Never state age suitability, materials, dimensions, weight, certifications (BIS/ISI/CE), warranty, battery type or country of origin unless that exact field is present.
  - When a fact is missing, leave the related sentence out and add the field name to `missing_facts[]`.
  - No superlatives about safety. No competitor or brand names that are not in the facts.
  - Write Indian-English, parent-friendly copy, and avoid repeating phrasing across products.

---

## 3. Write path: how generated content reaches the product

The rule is that **AI writes drafts, people or explicit policy publish.** This fixes the current violation of ADR-005 by `ProductCompleteService`.

1. Every AI field write goes through a new `AiContentWriter`. It checks:
   - the field is in the task's `writableFields` allow-list;
   - the target field's provenance (new, DATABASE_AUDIT rec. 5) is not `manual` or `locked`, unless the run was started with an explicit `overwriteManual=true` that an admin with a new `ai:overwrite` permission confirmed;
   - a `product_versions` snapshot of all PIM tables was taken first.
2. Results land in `ai_generated_content` as drafts, grouped by `run_id`.
3. A **policy** setting decides what happens next:

| Setting | Effect | When to use |
|---|---|---|
| `ai.autoApply = never` | Default. Everything waits for review. | Until the eval passes. |
| `ai.autoApply = empty_fields_only` | Auto-apply only to fields that are empty, and only if the judge passed and no banned claim was found. | After the 20-product eval. |
| `ai.autoApply = all` | Not recommended. | — |

4. Approval writes through `PimService` (so the existing audit, dual-write and lifecycle events run) and records provenance `ai_approved`, with `approved_by`, `prompt_version_id` and `model`.

---

## 4. Claude vs ChatGPT comparison framework

Location: `apps/api/scripts/ai-eval/`. It is a script, not a service, because it runs rarely.

### 4.1 Setup

- **Sample:** 20 real products: 8 well-documented, 8 sparse (missing age, material or brand), and 4 with tricky images. The set is fixed in `eval-set.json` so every run compares like with like.
- **Contenders:**
  - Claude Opus 5.5 (effort high)
  - Claude Sonnet 5.5
  - The **current production OpenAI model** — read `OPENAI_MODEL` on Railway; the env default is `gpt-4o-mini`, but the code comments mention `gpt-6.1-terra`
  - Gemini 3.5 Flash
- **Fairness:** all four use the same prompt, the same input facts and the same JSON schema.

### 4.2 Metrics

| Metric | How it is measured |
|---|---|
| Accuracy / factual correctness | Deterministic pass: every number, age, material and certification in the output must appear in the input facts (regex + normalisation), plus the cross-model judge, plus a **human review sheet**: 2 staff blind-rate 1–5 with the model names hidden. **The human rating is the deciding metric.** |
| SEO quality | Title 50–60 characters and description 140–160 characters; primary keyword in the title; no keyword stuffing (repetition ratio); unique across the 20 products (trigram similarity < 0.5). |
| Output consistency | Each contender runs 3 times on 5 products; compare field-level similarity and schema-pass rate. |
| Processing time | Wall-clock from the gateway logs: p50 and p95. |
| Cost per product | From `usage`, using the pricing table in §2.5. |

### 4.3 Running it

- **Output:** `eval-report-<date>.md` plus a CSV of every field side by side, for the human raters.
- **Budget:** ≈ **$4–6** in total, Claude share ≈ $3.
  - One run of 20 products × 4 contenders, plus the consistency runs.
  - It runs once, and again only after a prompt change.
- **Decision rule:**
  - The cheapest model within 0.3 points of the best human score wins the content task.
  - Any model with a factual-error rate above 2% is disqualified.

---

## 5. Implementation tasks

Detailed sequencing is in IMPLEMENTATION_PLAN.md.

| # | Task | Files | Complexity | Tests |
|---|---|---|---|---|
| C1 | `ClaudeProviderAdapter` + config + registration | `providers/claude.adapter.ts`, `provider-manager.service.ts`, `config/env.schema.ts`, `config.service.ts`, `package.json` | M | Unit tests with a mocked SDK: param mapping (no temperature), refusal, 429 retry-after, usage mapping |
| C2 | Task registry + zod schemas + JSON-schema mapping in all 3 adapters | `tasks/*`, `gateway.types.ts`, adapters | M | Schema round-trip tests; invalid output → validation error |
| C3 | Fix cost accounting + Claude pricing + new log columns | `cost/token-pricing.ts`, `ai-gateway.service.ts`, migration | S | Pricing tests incl. cache/batch; cache hit = $0 |
| C4 | BudgetGuard + `ai_budget_limits` + alerts | `gateway/budget.guard.ts`, migration | M | Cap reached → blocked; customer class degrades |
| C5 | `ClaudeBatchRunner` | `jobs/claude-batch.runner.ts`, `ai-job.service.ts` | M | Mocked batch lifecycle; out-of-order results; expiry requeue |
| C6 | `AiContentWriter` + provenance + snapshots (with DATABASE_AUDIT rec. 5–6) | `services/ai-content-writer.ts`, PIM repo, migration | L | Manual field never overwritten; snapshot before write; restore |
| C7 | Eval harness | `apps/api/scripts/ai-eval/*` | M | Dry-run mode with the stub provider |
