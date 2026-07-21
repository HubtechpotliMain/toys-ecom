# Phase 10.4 — AI Services

Domain facades over `AiGatewayService` for product, SEO, marketing, translation, and image workflows.

## Services

| Service | Module | Prompt slugs |
|---------|--------|--------------|
| `ProductAiService` | product | `product.content` |
| `SeoAiService` | seo | `seo.product_meta`, `seo.page_meta` |
| `MarketingAiService` | marketing | `marketing.campaign_copy`, `marketing.email_copy` |
| `TranslationAiService` | translation | `translation.locale` |
| `ImageAiService` | image | `product.image_alt`, `media.asset_metadata` |

Shared HITL: `AiContentService` (approve/reject drafts in `ai_generated_content`).

## API (`/v1/admin/ai/services`)

| Method | Path | Permission |
|--------|------|------------|
| POST | `/product/content` | `ai:write` |
| POST | `/seo/product-meta` | `ai:seo:write` |
| POST | `/seo/page-meta` | `ai:seo:write` |
| POST | `/marketing/campaign` | `ai:write` |
| POST | `/marketing/email` | `ai:write` |
| POST | `/translation/translate` | `ai:write` |
| POST | `/translation/product/:productId` | `ai:write` |
| POST | `/image/product-alt` | `ai:write` |
| POST | `/image/media-metadata` | `ai:write` |

Legacy routes on `/admin/ai/seo/generate` remain and delegate to the same facades.

## Migration

`database/drizzle/0029_ai_services.sql` — seeds `seo.page_meta`, `marketing.*`, `translation.locale`.

## Admin

- `/ai/services` — sample runners for marketing, SEO page meta, translation
- Product/image flows: call API from product editor or PLM (entity IDs required)
