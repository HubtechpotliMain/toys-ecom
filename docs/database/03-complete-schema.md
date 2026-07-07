# Document 3 — Complete Database Schema

**Khilona Junction Enterprise Database Architecture**  
**Version:** 1.0 · **Phase:** 2  
**Total tables:** ~125 (69 implemented, ~56 planned extensions)

**Legend:** ✅ Exists in `packages/db` · 🆕 Planned extension

---

## Schema Conventions (All Tables)

| Column | Type | Notes |
|--------|------|-------|
| `id` | UUID PK | `DEFAULT gen_random_uuid()` |
| `created_at` | TIMESTAMPTZ | NOT NULL DEFAULT NOW() |
| `updated_at` | TIMESTAMPTZ | NOT NULL DEFAULT NOW() |
| `deleted_at` | TIMESTAMPTZ | NULL = active (where soft delete applies) |
| `created_by` | UUID FK → admins | Admin mutations |
| `updated_by` | UUID FK → admins | Admin mutations |

---

## Module 1 — Catalog

### categories ✅

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | |
| name | VARCHAR(100) | NOT NULL | Display name |
| slug | VARCHAR(255) | NOT NULL, UQ partial | URL slug |
| description | TEXT | | SEO content |
| image_url | TEXT | | Category image |
| parent_id | UUID | FK → categories | 🆕 Self-ref for tree (replace flat only) |
| sort_order | INTEGER | DEFAULT 0 | Nav order |
| is_active | BOOLEAN | DEFAULT true | |
| meta_title | VARCHAR(255) | | SEO |
| meta_description | TEXT | | SEO |
| path | LTREE | 🆕 | Materialized path for hierarchy queries |

### subcategories ✅

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | |
| category_id | UUID | FK → categories | |
| name, slug, description, image_url | | | Same as category |
| sort_order, is_active | | | |

### brands ✅

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | |
| name | VARCHAR(100) | NOT NULL | Manufacturer name |
| slug | VARCHAR(255) | UQ partial | |
| description | TEXT | | Brand story |
| logo_url | TEXT | | |
| website_url | TEXT | | |
| is_active | BOOLEAN | DEFAULT true | |
| meta_title, meta_description | | 🆕 | Brand page SEO |

### products ✅

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | |
| category_id | UUID | FK, NOT NULL | |
| subcategory_id | UUID | FK nullable | |
| brand_id | UUID | FK nullable | |
| name | VARCHAR(255) | NOT NULL | |
| slug | VARCHAR(255) | UQ partial | |
| description | TEXT | | Approved content |
| short_description | VARCHAR(500) | | PLP card |
| base_price | NUMERIC(12,2) | NOT NULL | INR |
| compare_at_price | NUMERIC(12,2) | | MRP / strike price |
| hsn_code | VARCHAR(20) | | GST HSN |
| gst_rate | NUMERIC(5,2) | DEFAULT 18.00 | |
| is_active | BOOLEAN | DEFAULT false | |
| is_featured | BOOLEAN | DEFAULT false | |
| age_min | INTEGER | 🆕 | Months |
| age_max | INTEGER | 🆕 | Months |
| safety_certifications | JSONB | 🆕 | BIS, CE, etc. |
| meta_title, meta_description | | | |
| canonical_url | TEXT | | |
| og_image_url | TEXT | | |
| schema_markup | JSONB | | Pre-rendered JSON-LD |
| view_count | INTEGER | DEFAULT 0 | Denormalized |
| average_rating | NUMERIC(3,2) | 🆕 | Denormalized |
| review_count | INTEGER | 🆕 | Denormalized |
| version | INTEGER | 🆕 | Optimistic locking |
| published_at | TIMESTAMPTZ | 🆕 | Go-live time |

### product_variants ✅

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | |
| product_id | UUID | FK CASCADE | |
| sku | VARCHAR(100) | UQ | Stock keeping unit |
| name | VARCHAR(255) | | e.g. "Red / Large" |
| price | NUMERIC(12,2) | | Override base_price |
| compare_at_price | NUMERIC(12,2) | | |
| weight_grams | INTEGER | 🆕 | Shipping calc |
| dimensions_cm | JSONB | 🆕 | {l, w, h} |
| barcode | VARCHAR(50) | 🆕 | EAN/UPC |
| is_active | BOOLEAN | DEFAULT true | |
| sort_order | INTEGER | DEFAULT 0 | |

### product_images ✅

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | |
| product_id | UUID | FK CASCADE | |
| variant_id | UUID | FK nullable | 🆕 Variant-specific image |
| url | TEXT | NOT NULL | R2 CDN URL |
| alt | VARCHAR(255) | | SEO / a11y |
| sort_order | INTEGER | DEFAULT 0 | |
| width, height | INTEGER | 🆕 | Layout stability |
| blur_hash | VARCHAR(100) | 🆕 | Placeholder |

### product_videos ✅

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | |
| product_id | UUID | FK CASCADE | |
| url | TEXT | NOT NULL | |
| thumbnail_url | TEXT | | |
| title | VARCHAR(255) | | |
| sort_order | INTEGER | | |

### product_documents 🆕

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| id | UUID | PK | |
| product_id | UUID | FK CASCADE | |
| title | VARCHAR(255) | | Manual, safety sheet |
| url | TEXT | NOT NULL | PDF in R2 |
| document_type | VARCHAR(50) | | manual, safety, certificate |
| sort_order | INTEGER | | |

### attributes ✅ · attribute_values 🆕 · product_attribute_values 🆕

**attributes:** name, slug, type (text, number, select), is_filterable  
**attribute_values:** attribute_id, value, sort_order  
**product_attribute_values:** product_id, attribute_value_id (M:N bridge)

### product_specifications 🆕

| Column | Type | Description |
|--------|------|-------------|
| product_id | UUID FK | |
| spec_key | VARCHAR(100) | e.g. "Battery" |
| spec_value | TEXT | e.g. "AA x 2" |
| sort_order | INTEGER | |

### tags 🆕 · product_tags 🆕

**tags:** name, slug  
**product_tags:** product_id, tag_id

### collections ✅ · collection_products ✅

**collections:** name, slug, description, image_url, is_active, sort_order, meta_*  
**collection_products:** collection_id, product_id, sort_order

---

## Module 2 — Inventory

### warehouses 🆕

| Column | Type | Description |
|--------|------|-------------|
| id | UUID PK | |
| name | VARCHAR(100) | e.g. "Mumbai FC" |
| code | VARCHAR(20) UQ | WH-MUM |
| address | JSONB | Full address |
| is_default | BOOLEAN | Single default at launch |
| is_active | BOOLEAN | |

### inventory ✅ (extends)

| Column | Type | Description |
|--------|------|-------------|
| variant_id | UUID UQ FK | |
| warehouse_id | UUID FK | 🆕 Default warehouse |
| quantity | INTEGER | Available stock |
| reserved_quantity | INTEGER | Cart/checkout holds |
| low_stock_threshold | INTEGER | Alert trigger |
| version | INTEGER | Optimistic lock |

### inventory_locations 🆕

Per warehouse per variant quantities (multi-warehouse).

### stock_movements 🆕 (extends stock_history ✅)

| Column | Type | Description |
|--------|------|-------------|
| variant_id | UUID FK | |
| warehouse_id | UUID FK | |
| movement_type | VARCHAR(30) | sale, return, purchase, adjustment |
| quantity_change | INTEGER | Signed |
| quantity_before, quantity_after | INTEGER | |
| reference_type, reference_id | | order, purchase_entry |
| notes | TEXT | |
| created_by | UUID | |

### purchase_entries 🆕 · purchase_entry_items 🆕

Inbound stock from suppliers. Header + line items by variant.

### reserved_stock 🆕

| Column | Type | Description |
|--------|------|-------------|
| variant_id | UUID | |
| order_id | UUID nullable | |
| cart_id | UUID nullable | |
| quantity | INTEGER | |
| expires_at | TIMESTAMPTZ | Release if checkout abandoned |

### low_stock_alerts 🆕

Alert history when inventory crosses threshold.

---

## Module 3 — Customers

**Design:** `users` table IS the customer. Extension tables below.

### users ✅

| Column | Type | Description |
|--------|------|-------------|
| email | VARCHAR(255) | UQ partial |
| phone | VARCHAR(20) | |
| email_verified_at, phone_verified_at | TIMESTAMPTZ | |
| password_hash | VARCHAR(255) | bcrypt |
| first_name, last_name | VARCHAR(100) | |
| avatar_url | TEXT | |
| role_id | UUID FK | customer role |
| google_id | VARCHAR(255) | OAuth |
| status | VARCHAR(20) | active, suspended |
| last_login_at | TIMESTAMPTZ | 🆕 |
| marketing_opt_in | BOOLEAN | 🆕 |

### customer_addresses ✅ (as user_addresses or extend)

| Column | Type | Description |
|--------|------|-------------|
| user_id | UUID FK | |
| label | VARCHAR(50) | Home, Office |
| name, phone | | Recipient |
| address_line1, address_line2 | | |
| city, state, pincode | | |
| country | CHAR(2) DEFAULT 'IN' | |
| is_default | BOOLEAN | |
| latitude, longitude | NUMERIC | 🆕 Optional |

### customer_preferences 🆕

| Column | Type | Description |
|--------|------|-------------|
| user_id | UUID UQ FK | |
| preferred_age_ranges | JSONB | Shopping prefs |
| notification_email | BOOLEAN | |
| notification_sms | BOOLEAN | |
| notification_push | BOOLEAN | |
| language | VARCHAR(10) DEFAULT 'en' | |

### customer_activity 🆕

| Column | Type | Description |
|--------|------|-------------|
| user_id | UUID FK | |
| activity_type | VARCHAR(50) | view, search, add_cart |
| entity_type, entity_id | | product, category |
| metadata | JSONB | |
| created_at | TIMESTAMPTZ | Append-only |

### sessions ✅ · device_history ✅

Existing auth session tracking.

### saved_payment_methods 🆕

| Column | Type | Description |
|--------|------|-------------|
| user_id | UUID FK | |
| provider | VARCHAR(50) | cashfree |
| token_reference | VARCHAR(255) | Tokenized only — NO card numbers |
| last_four | VARCHAR(4) | Display only |
| card_brand | VARCHAR(20) | |
| expires_at | DATE | |
| is_default | BOOLEAN | |

---

## Module 4 — Authentication

### roles ✅ · permissions ✅ · role_permissions ✅

Customer RBAC. Admin separate tables below.

### refresh_tokens ✅ · sessions ✅ · otp_records ✅ · login_history 🆕

**login_history:** user_id, ip, user_agent, success, failure_reason, created_at

### admins ✅ · admin_roles ✅ · admin_permissions ✅ · admin_sessions ✅

Separate admin identity model. No shared table with customers.

---

## Module 5 — Orders & Commerce

### carts ✅ · cart_items ✅

Guest carts via `guest_id` VARCHAR. User carts via `user_id`.

### wishlists ✅ · wishlist_items ✅

One wishlist per user.

### orders ✅ (extends)

| Column | Type | Description |
|--------|------|-------------|
| order_number | VARCHAR(20) | UQ human-readable |
| user_id | UUID FK nullable | Guest orders null |
| guest_email | VARCHAR(255) | Guest checkout |
| status | VARCHAR(30) | |
| subtotal, discount, shipping, tax, total | NUMERIC(12,2) | |
| coupon_id | UUID FK nullable | |
| shipping_address | JSONB | Snapshot |
| billing_address | JSONB | Snapshot |
| notes | TEXT | Customer notes |
| ip_address | VARCHAR(45) | Fraud |
| user_agent | TEXT | |

### order_items ✅

Snapshot: product_name, sku, variant_name, unit_price, quantity, gst_rate, line_total.

### order_status_history 🆕

| Column | Type | Description |
|--------|------|-------------|
| order_id | UUID FK | |
| from_status, to_status | VARCHAR(30) | |
| notes | TEXT | |
| created_by | UUID | Admin or system |
| created_at | TIMESTAMPTZ | Append-only |

### payments ✅ · payment_logs ✅ · payment_webhooks ✅

Cashfree integration. Immutable amount after success.

### refunds 🆕

| Column | Type | Description |
|--------|------|-------------|
| order_id | UUID FK | |
| payment_id | UUID FK | |
| amount | NUMERIC(12,2) | |
| reason | TEXT | |
| status | VARCHAR(20) | pending, processed, failed |
| provider_refund_id | VARCHAR(100) | |
| processed_at | TIMESTAMPTZ | |

### invoices ✅

GST invoice PDF reference and number.

### shipments ✅ · tracking_events 🆕

**tracking_events:** shipment_id, status, location, description, occurred_at

### returns 🆕 · return_items 🆕 · exchanges 🆕

Return request workflow with item-level reasons and exchange linkage.

### coupons ✅ · coupon_usage ✅

---

## Module 6 — Reviews

### reviews ✅ (extends)

| Column | Type | Description |
|--------|------|-------------|
| product_id | UUID FK | |
| user_id | UUID FK | |
| order_id | UUID FK | Verified purchase |
| rating | INTEGER CHECK 1-5 | |
| title | VARCHAR(255) | |
| body | TEXT | |
| is_approved | BOOLEAN | Moderation |
| ai_summary_included | BOOLEAN | 🆕 |
| helpful_count | INTEGER | Denormalized |

### review_images 🆕 · review_votes 🆕

### product_questions 🆕 · product_answers 🆕

Q&A on PDP with admin or community answers.

---

## Module 7 — Marketing

### promotions 🆕 · promotion_products 🆕

Time-bound sales beyond simple coupons.

### banners ✅ · campaigns 🆕

**campaigns:** name, starts_at, ends_at, utm_params

### gift_cards 🆕 · gift_card_transactions 🆕

### loyalty_points 🆕 · loyalty_transactions 🆕

### referral_codes 🆕 · referral_redemptions 🆕

---

## Module 8 — SEO

### seo_metadata 🆕 (centralized or per-entity)

| Column | Type | Description |
|--------|------|-------------|
| entity_type | VARCHAR(50) | product, category, brand, page |
| entity_id | UUID | |
| meta_title, meta_description | | |
| canonical_url | TEXT | |
| og_image_url | TEXT | |
| robots | VARCHAR(50) | index, noindex |
| rendered_json_ld | JSONB | Cache |

### seo_redirects 🆕

| from_path | to_path | status_code | 301/302 |

### sitemap_queue 🆕

Entities pending sitemap regeneration.

### meta_templates 🆕

| entity_type | title_template | description_template |

### structured_data_cache 🆕

Pre-computed JSON-LD by entity.

---

## Module 9 — AI

### ai_generated_content 🆕

| Column | Type | Description |
|--------|------|-------------|
| entity_type, entity_id | | product, blog |
| content_type | VARCHAR(50) | description, faq, alt_text |
| content | TEXT | Generated output |
| status | VARCHAR(20) | draft, approved, rejected |
| prompt_version | VARCHAR(20) | |
| model | VARCHAR(50) | gpt-4o |
| token_count | INTEGER | Cost tracking |
| approved_by | UUID FK | Admin |
| approved_at | TIMESTAMPTZ | |

### ai_product_descriptions 🆕 · ai_seo_history 🆕

Version history per generation attempt.

### ai_recommendations 🆕

| user_id, product_id, score, algorithm, expires_at |

### ai_search_logs 🆕

| query, parsed_intent JSONB, result_count, user_id, latency_ms |

### ai_prompt_history 🆕

| prompt_template_id, request, response, tokens, cost |

### ai_embeddings_metadata 🆕

| entity_type, entity_id, model, vector_id, indexed_at |

Vectors stored in Meilisearch/Vectorize; PG stores metadata only.

### ai_cache 🆕

| cache_key, response, expires_at | Idempotent AI responses |

---

## Module 10 — Analytics

### event_tracking 🆕

| Column | Type | Description |
|--------|------|-------------|
| event_name | VARCHAR(100) | page_view, add_to_cart |
| user_id | UUID nullable | |
| session_id | VARCHAR(100) | |
| properties | JSONB | |
| occurred_at | TIMESTAMPTZ | Partition key |

### product_analytics_daily 🆕 · search_analytics_daily 🆕

Aggregated counters per day.

### customer_analytics 🆕

Lifetime value, order count, last order date — denormalized profile.

### order_analytics 🆕

Conversion attribution per channel.

### conversion_funnels 🆕 · revenue_reports 🆕 · dashboard_snapshots 🆕

Pre-computed admin dashboard data.

---

## Module 11 — Notifications

### notifications ✅ (extends)

### email_queue 🆕 · sms_queue 🆕 · push_notifications 🆕

| status | pending, sent, failed | retries |

### notification_templates 🆕

| channel, slug, subject, body_template |

---

## Module 12 — CMS

### pages 🆕 · page_versions 🆕

Static content pages with versioning.

### blogs ✅ · blog_versions 🆕

### faqs ✅ · policies 🆕

### homepage_sections ✅ · hero_sections ✅ · banners ✅

### contacts ✅

---

## Module 13 — System

### settings ✅ · feature_flags ✅

### audit_logs ✅ · entity_changes 🆕

Field-level diff JSONB.

### activity_logs 🆕

System-level events (non-admin).

### error_logs 🆕

Application errors stored for debug (30-day retention).

### background_jobs 🆕

| queue, payload JSONB, status, attempts, scheduled_at |

### scheduled_tasks 🆕

Cron definitions.

### api_keys ✅ · rate_limit_rules ✅

---

## Table Count Summary

| Module | Existing | Planned | Total |
|--------|----------|---------|-------|
| Catalog | 14 | 8 | 22 |
| Inventory | 2 | 6 | 8 |
| Customers | 4 | 4 | 8 |
| Authentication | 14 | 1 | 15 |
| Orders | 12 | 8 | 20 |
| Reviews | 1 | 5 | 6 |
| Marketing | 2 | 8 | 10 |
| SEO | 2 | 5 | 7 |
| AI | 0 | 8 | 8 |
| Analytics | 0 | 8 | 8 |
| Notifications | 1 | 4 | 5 |
| CMS | 10 | 4 | 14 |
| System | 6 | 5 | 11 |
| **Total** | **~69** | **~56** | **~125** |

---

## Related Documents

- [02 — ER Diagram](02-er-diagram.md)
- [04 — Constraints](04-constraints.md)
- [05 — Index Strategy](05-index-strategy.md)
