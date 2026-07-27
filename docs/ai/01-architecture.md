# Document 010 — Enterprise AI Platform Architecture

**Document:** 010  
**Version:** 1.0  
**Last updated:** July 20, 2026  
**Phase in focus:** 10.1 — AI Foundation

---

## Executive Summary

Khilona Junction already has thin OpenAI usage (`AiService`, `MediaAiService`) with hardcoded prompts and no shared gateway. Document 010 elevates this into a **provider-independent Enterprise AI Platform**. Business modules never call providers directly — every request flows through the **AI Gateway**.

**Target scale:** 5,000+ products · 100k customers · 10k concurrent · multi-brand ready.

---

## Architecture Principle

```
Business Module
  → AI Gateway
  → Prompt Engine
  → (optional) AI Queue
  → Provider Adapter
  → OpenAI / Gemini / Claude / …
  → Response Validator
  → Cache
  → Logs / Cost / DB
```

Switching providers is configuration-only. Prompt changes do not require code deploys (after Prompt Library is live).

---

## Current State (pre–10.1)

| Area | Status |
|------|--------|
| Direct `new OpenAI()` in AiService + MediaAiService | Exists (to be removed) |
| Draft / approve HITL (`ai_generated_content`) | Exists |
| Prompt library / versioning | Missing |
| Gateway / provider manager | Missing |
| Request logs + cost | Stub table unused |
| AI BullMQ queue | Missing |
| Admin AI platform UI | Missing (`aiApi` unused) |

---

## Module Map

| Module | Responsibility | Phase |
|--------|----------------|-------|
| **AI Gateway** | Auth context, rate limit hooks, prompt resolve, provider select, retry, validate, log | 10.1 |
| **Provider Manager** | Adapter registry, priority, failover | 10.1 |
| **Configuration** | Env + DB provider settings | 10.1 |
| **Logging** | Correlation ID, tokens, cost, latency, errors | 10.1 |
| **Prompt Library** | DB prompts + versions | 10.1 schema · 10.2 UI |
| **AI Cache** | Redis hash cache | 10.2 |
| **AI Queue / Jobs** | Async bulk generation | 10.3 |
| **Analytics / Cost dashboards** | Aggregations + admin UI | 10.4 |
| **Product / SEO / Marketing / CX / Search / Support services** | Feature facades over Gateway | 10.5+ |
| **Embeddings / Vector / Moderation / Translation** | Platform services | 10.5–10.6 |

---

## Gateway Pipeline (10.1)

1. Accept `AiGatewayRequest` (module, feature, promptKey / messages, variables, actor)
2. Sanitize input + basic prompt-injection heuristics
3. Resolve prompt template (DB production version → fallback built-in registry)
4. Select provider (request override → prompt default → platform default → priority list)
5. Execute with retries / backoff
6. Validate JSON when `responseFormat: 'json'`
7. Estimate cost from tokens
8. Persist `ai_request_logs`
9. Return structured `AiGatewayResult`

---

## Provider Abstraction

```ts
interface AiProviderAdapter {
  readonly code: string;
  isConfigured(): boolean;
  complete(input: AiCompletionInput): Promise<AiCompletionResult>;
}
```

| Provider | 10.1 | Notes |
|----------|------|-------|
| OpenAI | ✅ | Primary failover |
| Gemini | ✅ | `generateContent` via `@google/genai`; env `GEMINI_API_KEY` / `GOOGLE_API_KEY` |
| Stub | ✅ | Deterministic offline / tests |
| Claude / DeepSeek / OpenRouter | Adapter stubs | Config-ready; implement in 10.2+ |

---

## Security (10.1 baseline)

- Secrets only via env (never in DB plaintext)
- Input length limits + control-char strip
- Injection pattern detection (log + optional block)
- Permission checks on admin AI routes
- Full audit via `ai_request_logs` (sanitized payloads)

---

## RBAC

| Permission | Use |
|------------|-----|
| `ai:read` | Logs, prompts list, providers list |
| `ai:write` | Invoke gateway features / generate |
| `ai:prompt` | Manage prompt templates (10.2) |
| `ai:provider` | Provider settings |
| `ai:analytics` | Usage dashboards (10.4) |
| `ai:logs` | Raw log detail |
| `ai:cost` | Cost dashboard (10.4) |
| `ai:seo:write` / `ai:content:approve` | Legacy HITL (kept) |

---

## Acceptance Criteria (Platform)

- [x] Every new AI call can go through AI Gateway (legacy paths migrated in 10.1)
- [x] Provider switch is config/priority — not business-code rewrite
- [ ] Prompt changes without deploy (full Prompt Admin in 10.2)
- [x] Every gateway request logged with correlation ID
- [x] Every gateway request has estimated cost tracking
- [x] OpenAI today; additional providers without redesign
