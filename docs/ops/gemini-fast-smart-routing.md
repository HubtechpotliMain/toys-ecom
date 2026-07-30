# Gemini fast vs smart routing (Khilona Junction)

## Env

```env
GEMINI_API_KEY=...
GEMINI_FAST_MODEL=gemini-3.5-flash
GEMINI_SMART_MODEL=gemini-3.6-flash
GEMINI_FALLBACK_MODEL=gemini-3.5-flash-lite
AI_DEFAULT_PROVIDER=gemini
```

## Routing

| Tier | Model | Used for |
|---|---|---|
| **fast** (~80–90%) | `GEMINI_FAST_MODEL` | SEO, product content, meta, tags, FAQ, marketing copy, translation, alt text, bulk jobs |
| **smart** (~10–20%) | `GEMINI_SMART_MODEL` | Shopping assistant, gift finder, support chat, NL search intent, comparisons |
| **fallback** | `GEMINI_FALLBACK_MODEL` | Auto-retry if fast/smart return 404 / NOT_FOUND |

Implemented in `apps/api/src/modules/ai/config/model-router.ts` + gateway `prepareRequest`.

Controllers still call domain services (`SeoAiService`, `GiftFinderService`, …); they do not pick models.
