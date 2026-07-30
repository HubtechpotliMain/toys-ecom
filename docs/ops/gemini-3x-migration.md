# Gemini 3.x migration report (2026-07-30)

## Problem

New Gemini API users received:

```text
404 NOT_FOUND
This model models/gemini-2.5-flash is no longer available to new users.
```

`gemini-2.5-flash` is deprecated; Google recommends `gemini-3.6-flash`.

## Architecture (preserved)

Existing Nest AI platform kept (not rewritten):

```text
Controller → SeoAiService / ProductAiService / …
  → AiGatewayService
  → ProviderManagerService
  → GeminiProviderAdapter | OpenAiProviderAdapter
```

Provider interface remains `AiProviderAdapter` (`complete` / `stream`). Business services are unchanged.

Central config: `apps/api/src/modules/ai/config/ai.config.ts` + `AppConfigService.ai`.

## Changes

| Area | Change |
|---|---|
| Defaults | `GEMINI_MODEL=gemini-3.6-flash`, `GEMINI_FALLBACK_MODEL=gemini-3.5-flash-lite` |
| Adapter | On 404/NOT_FOUND/MODEL_NOT_FOUND, retry once with fallback model (silent to user if OK) |
| Health | `GET /v1/health/ai` |
| Startup | Logs model + key presence; errors if Gemini default missing key/model |
| Pricing map | Added 3.x model cost keys |
| Migration | `0053_gemini_3x_default_model.sql` |

## Env required (Railway)

```env
GEMINI_API_KEY=...
# or GOOGLE_API_KEY=...
GEMINI_MODEL=gemini-3.6-flash
GEMINI_FALLBACK_MODEL=gemini-3.5-flash-lite
AI_DEFAULT_PROVIDER=gemini
AI_ALLOW_STUB=false
```

## Manual steps

1. Set the env vars above on Railway (override any old `gemini-2.5-flash`).
2. Redeploy API so migration + code ship.
3. Verify: `GET /v1/health/ai` → `status: "connected"`, `model: "gemini-3.6-flash"`.
4. Retry admin **AI Generate** on SEO / product content.

## Deprecated removed from defaults

- Hardcoded/default `gemini-2.5-flash` / `gemini-2.0-flash` no longer used as primary.
- Legacy IDs remain only in cost-history map comments.
