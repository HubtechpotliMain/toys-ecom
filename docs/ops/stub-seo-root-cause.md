# Stub SEO metadata — root cause & fix (2026-07-30)

## Exact root cause

Identical SEO for every product came from the **stub AI provider**, not from Gemini/OpenAI.

Source:

`apps/api/src/modules/ai/providers/stub.adapter.ts`

```ts
meta_title: 'Stub Meta Title for Toys',
meta_description: 'Stub meta description for premium toys in India.',
```

Flow:

```text
AI Generate → PATCH/POST admin/ai/services/seo/product-meta
  → SeoAiService.generateProductMeta
  → AiGatewayService.complete
  → ProviderManager resolveChain
  → StubProviderAdapter.complete   ← used when live keys missing OR failover + AI_ALLOW_STUB
  → identical stub JSON → UI fills fields
```

AI was “succeeding” — with fake data. Missing/failing live keys were masked.

## Permanent fix

1. Stub **throws** on SEO/product meta instead of returning placeholders  
2. SEO/product/marketing/media modules **never** failover to stub  
3. `resolve()` no longer silently returns stub when no providers  
4. `SeoAiService` requires a live OpenAI/Gemini provider; rejects stub strings  
5. Product context enriched: brand, category, age, price  
6. Prompt migration `0040_seo_prompt_enrich_disable_stub.sql` disables DB stub provider + enriches production prompt  

## Railway (required)

Set at least one:

- `OPENAI_API_KEY=...`
- or `GEMINI_API_KEY=...` / `GOOGLE_API_KEY=...`

And:

- `AI_ALLOW_STUB=false` (or unset in production — default is already false)
- `AI_DEFAULT_PROVIDER=openai` or `gemini`

Then redeploy the API. Without a live key, AI Generate will now show a **clear error** instead of silent stub SEO.
