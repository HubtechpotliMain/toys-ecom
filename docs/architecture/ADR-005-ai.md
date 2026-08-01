# ADR-005: AI architecture (human-in-the-loop)

- **Status:** Accepted
- **Date:** 2026-08-01
- **Product Writer phase:** Phase 4 (after storefront consumes ProductView)

## Context

AI can accelerate catalog work (titles, descriptions, alt text, SEO, specs) but must not silently mutate live commerce data. Mistakes in toy compliance, age guidance, or claims are brand and legal risks.

## Decision

Treat AI like a **pull request**, never like a direct DB writer to published state:

```
AI → Draft suggestion → Employee review → Approve → Publish
```

- **Gateway:** Existing AI module (OpenAI/Gemini) with prompt templates under `apps/api/src/modules/ai/prompts/`
- **Wizard UX:** One floating **AI Assistant** with step-scoped actions (not dozens of scattered buttons)
- **Flags:** `generatedByAi` on content/SEO rows; activity events for audit
- **No AI → publish:** AI never sets product status to published or bypasses quality gates
- **Phase order:** AI Product Writer **after** ProductView + PDP are live so drafts write into a system employees already trust

## Alternatives considered

| Alternative | Why rejected |
|-------------|--------------|
| AI auto-publishes on save | Unacceptable risk for compliance/claims |
| Inline AI buttons on every field | Noisy UX; inconsistent prompts |
| Build AI Writer before storefront | Employees won’t see customer impact; wasted polish |
| Let AI call Drizzle repositories directly | Bypasses DTOs, dual-write, events, and review |

## Trade-offs

- **Pros:** Safe; auditable; fits enterprise catalog ops; clear UX
- **Cons:** Extra click for employees; drafts may stale if not applied
- **Cost:** Prompt governance and model routing ops

## Future migration path

1. Phase 1–2 — SEO/content assist via assistant + existing generate endpoints
2. Phase 4 — full AI Product Writer (multi-section drafts into PIM content)
3. Always persist drafts to PIM with `generatedByAi: true` pending review
4. Optional: confidence scores in Product Intelligence (AI Ready dimension)

## What must never change casually

- Do **not** allow AI to publish or approve products
- Do **not** let AI skip Catalog Rules / Product Health gates
- Do **not** hardcode product-type prompt logic in React — keep prompts server-side and config-driven where possible
- Do **not** store API keys in the admin client
- Do **not** write AI output straight to Meilisearch without going through ProductView + employee-approved PIM data

## References

- AI docs: `docs/ai/01-architecture.md`, `docs/ai/strategy.md`
- PIM prompts: `apps/api/src/modules/ai/prompts/templates/pim-prompts.ts`
- Wizard assistant: `apps/admin/components/products/wizard/AiAssistantDrawer.tsx`
