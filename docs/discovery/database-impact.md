# Database Impact — Discovery

## New tables

### `discovery_dimensions`

Unified taxonomy for age, interest, occasion, budget, trending, etc.

| Column | Type | Notes |
|--------|------|-------|
| type | varchar(30) | age, interest, occasion, budget, trending, ... |
| slug | varchar(255) | unique per type |
| name | varchar(255) | Customer-facing label |
| hero_title, hero_subtitle, hero_image_url | | CMS landing |
| buying_guide | text | Markdown/HTML content |
| faq | jsonb | `[{question, answer}]` |
| metadata | jsonb | ageMin, ageMax, priceMin, priceMax, emoji |
| seo_title, seo_description | | SEO |

### `discovery_dimension_products`

M:N link between dimensions and products with `sort_order`.

## Extended tables

### `collections`

- `collection_type` varchar(30) — manual, rule_based, trending, festival, marketing
- `rules` jsonb — optional dynamic membership rules

## Backward compatibility

- Existing `categories`, `collections`, `collection_products` unchanged in behavior
- Seeds map collection slugs into `discovery_dimensions.metadata.collectionSlug` where relevant
