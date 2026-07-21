# Phase 10.5 — Customer AI & Phase 10.6 — Analytics

## Overview

Phase 10.5 introduces four AI-powered customer-facing experiences:
**Gift Finder**, **AI Search**, **Shopping Assistant**, and **Support Assistant**.

Phase 10.6 delivers the **AI Analytics & Administration** dashboard covering usage, cost, prompt, provider, and health monitoring.

---

## Phase 10.5 — Customer AI

### Architecture

All customer AI routes go through `AiGatewayService` with `module: cx/search/support` and `metadata.actor: customer`, so every request is automatically logged to `ai_request_logs` with the correct attribution.

```
CustomerAiController  (/v1/*)
  ├── GiftFinderService        → cx.gift_finder prompt → SearchService
  ├── AiSearchService          → search.nl_intent prompt → SearchService
  ├── ShoppingAssistantService → cx.shopping_assistant / cx.product_assistant prompts
  └── SupportAssistantService  → support.faq_assistant prompt → SupportService (escalation)
```

All routes are `@Public() + @OptionalAuth()` — they work for guests and resolve an optional `userId` when a JWT is present.

### New API Endpoints

| Route | Purpose |
|-------|---------|
| `POST /v1/gift-finder/recommend` | Parse age/occasion/budget/interests → explanation + product shortlist |
| `POST /v1/search/ai` | Natural language search → parsed intent + product results |
| `POST /v1/assistant/chat` | General shopping assistant Q&A |
| `POST /v1/support/assistant` | Support FAQ; returns `escalate: true` if human needed |
| `POST /v1/support/assistant/escalate` | Create support ticket from AI conversation |

### Prompt Templates Seeded (`0030_customer_ai.sql`)

| Slug | Module | Feature |
|------|--------|---------|
| `cx.gift_finder` | cx | gift_finder |
| `search.nl_intent` | search | nl_intent |
| `cx.shopping_assistant` | cx | shopping_assistant |
| `cx.product_assistant` | cx | product_assistant |
| `support.faq_assistant` | support | faq_assistant |

### Gift Finder Web Page

`apps/web/app/(shop)/explore/gift-finder/page.tsx` now serves a real interactive UI with:
- Age, occasion, budget, and interests inputs
- AI explanation chip set for follow-up refinement
- Product grid from `SearchService` filtered by AI-parsed criteria

### Product Assistant Upgrade

`ProductQaService.assistantAnswer` now calls `ShoppingAssistantService.answerProduct` first, falling back to the existing rule-based logic if the AI call fails. This preserves zero-downtime availability while upgrading response quality.

### New Files

| File | Purpose |
|------|---------|
| `apps/api/src/modules/ai/customer/customer-ai.repository.ts` | `ai_search_logs` writes |
| `apps/api/src/modules/ai/customer/gift-finder.service.ts` | Gift Finder service |
| `apps/api/src/modules/ai/customer/ai-search.service.ts` | AI Search service |
| `apps/api/src/modules/ai/customer/shopping-assistant.service.ts` | Shopping & Product assistant |
| `apps/api/src/modules/ai/customer/support-assistant.service.ts` | Support FAQ + escalation |
| `apps/api/src/modules/ai/customer-ai.controller.ts` | Public customer AI controller |

---

## Phase 10.6 — Analytics & Administration

### Architecture

```
AiAnalyticsController  (/v1/admin/ai/analytics/*)
  └── AiAnalyticsService
        ├── AiPlatformRepository  (new analytics queries)
        ├── ProviderManagerService
        └── AiCacheService
```

### New Analytics Queries in `AiPlatformRepository`

| Method | Description |
|--------|-------------|
| `analyticsOverview(days)` | Requests, success, failures, tokens, cost, avg/p95 latency, cache hits, customer requests |
| `analyticsByFeature(days)` | Grouped by `module + feature` |
| `analyticsByPrompt(days)` | Grouped by `prompt_slug + prompt_version` with cache hits |
| `analyticsProviderHealth(days)` | Per-provider error rates and latency |
| `analyticsDailyRequests(days)` | Day-by-day time series |
| `findRequestLogById(id)` | Single log row detail |

### New Admin API Endpoints

| Route | Permission | Description |
|-------|------------|-------------|
| `GET /admin/ai/analytics/dashboard` | `ai:analytics` | Full dashboard payload |
| `GET /admin/ai/analytics/usage` | `ai:analytics` | Usage summary |
| `GET /admin/ai/analytics/cost` | `ai:cost` | Cost breakdown (daily, by module, by provider) |
| `GET /admin/ai/analytics/prompts` | `ai:analytics` | Prompt performance |
| `GET /admin/ai/analytics/providers` | `ai:provider` | Provider health |
| `GET /admin/ai/analytics/logs/:id` | `ai:logs` | Log row detail |

### Admin Dashboard Page

`apps/admin/app/(dashboard)/ai/analytics/page.tsx` provides:
- **Overview KPI bar** — requests, success/failures, tokens, cost, avg/p95 latency, cache hits, customer requests, cache key count
- **Daily trend table** — requests and cost per day
- **Prompt analytics table** — per slug/version requests, errors, latency, cache hits
- **Provider health table** — per provider requests, errors, latency, cost
- **Feature breakdown** — by module/feature grouping
- **Cost by module** summary
- **Gateway & cache health** — provider configured/enabled status, memory fallback warning

Day selector (7 / 14 / 30 / 90 days) is wired to all panels.

### Navigation

`AI Analytics` link added under the AI section in admin navigation.
