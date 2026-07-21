# Document 010 — API Contracts (Phase 10.1)

Base path: `/v1/admin/ai`

| Method | Path | Permission | Description |
|--------|------|------------|-------------|
| GET | `/health` | `ai:read` | Gateway health + provider runtime status |
| GET | `/providers` | `ai:provider` | DB provider registry + configured flags |
| GET | `/prompts` | `ai:read` | Prompt templates (`?module=`) |
| GET | `/prompts/:slug` | `ai:read` | Template + versions |
| GET | `/logs` | `ai:logs` | Request logs (`module`, `status`, `limit`, `offset`) |
| GET | `/usage` | `ai:analytics` | 30d usage rollup (`?days=`) |
| POST | `/seo/generate` | `ai:seo:write` | Legacy HITL generate (via Gateway) |
| GET | `/content/pending` | `ai:seo:write` | Pending drafts |
| PATCH | `/content/:id/approve` | `ai:content:approve` | Approve draft |
| PATCH | `/content/:id/reject` | `ai:content:approve` | Reject draft |
| POST | `/prompts` | `ai:prompt` | Create template + draft v1 |
| PATCH | `/prompts/:slug` | `ai:prompt` | Update template metadata |
| POST | `/prompts/:slug/versions` | `ai:prompt` | New version (optional `fromVersionId`) |
| PATCH | `/prompts/:slug/versions/:id` | `ai:prompt` | Edit draft version |
| POST | `/prompts/:slug/versions/:id/promote` | `ai:prompt` | Promote to `testing` or `production` |
| POST | `/prompts/:slug/versions/:id/rollback` | `ai:prompt` | Set version as production |
| POST | `/prompts/:slug/versions/:id/test` | `ai:write` | Test with variables (skip cache) |
| POST | `/prompts/:slug/versions/compare` | `ai:prompt` | Diff two versions |

### AI Services (`/v1/admin/ai/services`) — Phase 10.4

| Method | Path | Permission | Description |
|--------|------|------------|-------------|
| POST | `/product/content` | `ai:write` | Product name, descriptions, tags |
| POST | `/seo/product-meta` | `ai:seo:write` | Product meta title/description |
| POST | `/seo/page-meta` | `ai:seo:write` | CMS/category page meta |
| POST | `/marketing/campaign` | `ai:write` | Campaign headline, body, CTA |
| POST | `/marketing/email` | `ai:write` | Email subject, preheader, body |
| POST | `/translation/translate` | `ai:write` | Translate arbitrary text |
| POST | `/translation/product/:productId` | `ai:write` | Translate product field |
| POST | `/image/product-alt` | `ai:write` | Product image alt text (HITL draft) |
| POST | `/image/media-metadata` | `ai:write` | DAM metadata suggestions |

## Gateway internal contract

```ts
AiGatewayService.complete({
  module, feature, promptSlug?, promptVersionId?, variables?, messages?,
  provider?, model?, userId?, metadata?, strictSecurity?, skipCache?
}) → AiGatewayResult
```

Business modules must call `AiGatewayService` only — never provider SDKs.
