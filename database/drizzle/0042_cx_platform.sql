-- Document 016 — Enterprise Customer Experience Platform

-- Extend customer preferences for CX preference center
ALTER TABLE "customer_preferences"
  ADD COLUMN IF NOT EXISTS "currency" varchar(10) NOT NULL DEFAULT 'INR',
  ADD COLUMN IF NOT EXISTS "theme" varchar(30) NOT NULL DEFAULT 'system',
  ADD COLUMN IF NOT EXISTS "accessibility" jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS "favorite_category_ids" jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS "favorite_brand_ids" jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS "notification_low_stock" boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "notification_price_drop" boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "notification_back_in_stock" boolean NOT NULL DEFAULT true;

CREATE TABLE IF NOT EXISTS "cx_customer_profiles" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid REFERENCES "users"("id") ON DELETE cascade,
  "guest_id" varchar(255),
  "brand_id" uuid,
  "preferred_category_ids" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "preferred_brand_ids" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "age_groups" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "favorite_themes" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "price_min" numeric(12, 2),
  "price_max" numeric(12, 2),
  "language" varchar(10) NOT NULL DEFAULT 'en',
  "currency" varchar(10) NOT NULL DEFAULT 'INR',
  "region" varchar(50),
  "loyalty_tier" varchar(30) NOT NULL DEFAULT 'bronze',
  "engagement_score" integer NOT NULL DEFAULT 0,
  "personalization_score" integer NOT NULL DEFAULT 0,
  "consent_personalization" boolean NOT NULL DEFAULT true,
  "consent_analytics" boolean NOT NULL DEFAULT true,
  "consent_marketing" boolean NOT NULL DEFAULT false,
  "last_active_at" timestamptz,
  "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "uq_cx_profile_user" ON "cx_customer_profiles" ("user_id");
CREATE INDEX IF NOT EXISTS "idx_cx_profile_guest" ON "cx_customer_profiles" ("guest_id");
CREATE INDEX IF NOT EXISTS "idx_cx_profile_engagement" ON "cx_customer_profiles" ("engagement_score");

CREATE TABLE IF NOT EXISTS "cx_browsing_history" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid REFERENCES "users"("id") ON DELETE set null,
  "guest_id" varchar(255),
  "entity_type" varchar(30) NOT NULL,
  "entity_id" varchar(255) NOT NULL,
  "entity_slug" varchar(255),
  "label" varchar(255),
  "viewed_at" timestamptz NOT NULL DEFAULT now(),
  "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS "idx_cx_browse_user_time" ON "cx_browsing_history" ("user_id", "viewed_at");
CREATE INDEX IF NOT EXISTS "idx_cx_browse_guest_time" ON "cx_browsing_history" ("guest_id", "viewed_at");
CREATE INDEX IF NOT EXISTS "idx_cx_browse_entity" ON "cx_browsing_history" ("entity_type", "entity_id");

CREATE TABLE IF NOT EXISTS "cx_recent_searches" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid REFERENCES "users"("id") ON DELETE set null,
  "guest_id" varchar(255),
  "query" varchar(500) NOT NULL,
  "result_count" integer,
  "searched_at" timestamptz NOT NULL DEFAULT now(),
  "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX IF NOT EXISTS "idx_cx_searches_user" ON "cx_recent_searches" ("user_id", "searched_at");
CREATE INDEX IF NOT EXISTS "idx_cx_searches_guest" ON "cx_recent_searches" ("guest_id", "searched_at");

CREATE TABLE IF NOT EXISTS "cx_compare_sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid REFERENCES "users"("id") ON DELETE set null,
  "guest_id" varchar(255),
  "share_token" varchar(64),
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_cx_compare_user" ON "cx_compare_sessions" ("user_id");
CREATE INDEX IF NOT EXISTS "idx_cx_compare_guest" ON "cx_compare_sessions" ("guest_id");
CREATE UNIQUE INDEX IF NOT EXISTS "uq_cx_compare_share" ON "cx_compare_sessions" ("share_token");

CREATE TABLE IF NOT EXISTS "cx_compare_items" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "session_id" uuid NOT NULL REFERENCES "cx_compare_sessions"("id") ON DELETE cascade,
  "product_id" uuid NOT NULL REFERENCES "products"("id") ON DELETE cascade,
  "sort_order" integer NOT NULL DEFAULT 0,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "uq_cx_compare_product" ON "cx_compare_items" ("session_id", "product_id");
CREATE INDEX IF NOT EXISTS "idx_cx_compare_items_session" ON "cx_compare_items" ("session_id");

CREATE TABLE IF NOT EXISTS "cx_saved_filters" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid NOT NULL REFERENCES "users"("id") ON DELETE cascade,
  "name" varchar(120) NOT NULL,
  "filter_payload" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "is_default" boolean NOT NULL DEFAULT false,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_cx_saved_filters_user" ON "cx_saved_filters" ("user_id");

CREATE TABLE IF NOT EXISTS "cx_experience_rules" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "slug" varchar(100) NOT NULL UNIQUE,
  "name" varchar(255) NOT NULL,
  "rule_type" varchar(50) NOT NULL,
  "priority" integer NOT NULL DEFAULT 100,
  "is_active" boolean NOT NULL DEFAULT true,
  "conditions" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "actions" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "brand_id" uuid,
  "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_cx_rules_type_active" ON "cx_experience_rules" ("rule_type", "is_active");
CREATE INDEX IF NOT EXISTS "idx_cx_rules_priority" ON "cx_experience_rules" ("priority");

CREATE TABLE IF NOT EXISTS "cx_smart_collections" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "slug" varchar(100) NOT NULL UNIQUE,
  "name" varchar(255) NOT NULL,
  "description" text,
  "strategy" varchar(50) NOT NULL,
  "config" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "is_active" boolean NOT NULL DEFAULT true,
  "sort_order" integer NOT NULL DEFAULT 0,
  "brand_id" uuid,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_cx_smart_collections_active" ON "cx_smart_collections" ("is_active", "sort_order");

CREATE TABLE IF NOT EXISTS "cx_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "event_type" varchar(80) NOT NULL,
  "user_id" uuid REFERENCES "users"("id") ON DELETE set null,
  "guest_id" varchar(255),
  "session_id" varchar(100),
  "brand_id" uuid,
  "payload" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "processed_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_cx_events_type_time" ON "cx_events" ("event_type", "created_at");
CREATE INDEX IF NOT EXISTS "idx_cx_events_user" ON "cx_events" ("user_id", "created_at");
CREATE INDEX IF NOT EXISTS "idx_cx_events_unprocessed" ON "cx_events" ("processed_at");

CREATE TABLE IF NOT EXISTS "cx_recommendation_impressions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid REFERENCES "users"("id") ON DELETE set null,
  "guest_id" varchar(255),
  "block" varchar(80) NOT NULL,
  "product_id" uuid REFERENCES "products"("id") ON DELETE set null,
  "position" integer,
  "surface" varchar(80),
  "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_cx_rec_imp_block" ON "cx_recommendation_impressions" ("block", "created_at");
CREATE INDEX IF NOT EXISTS "idx_cx_rec_imp_user" ON "cx_recommendation_impressions" ("user_id");

CREATE TABLE IF NOT EXISTS "cx_recommendation_clicks" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid REFERENCES "users"("id") ON DELETE set null,
  "guest_id" varchar(255),
  "block" varchar(80) NOT NULL,
  "product_id" uuid REFERENCES "products"("id") ON DELETE set null,
  "position" integer,
  "surface" varchar(80),
  "revenue" numeric(12, 2),
  "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_cx_rec_click_block" ON "cx_recommendation_clicks" ("block", "created_at");
CREATE INDEX IF NOT EXISTS "idx_cx_rec_click_user" ON "cx_recommendation_clicks" ("user_id");

CREATE TABLE IF NOT EXISTS "cx_recommendation_daily" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "date" date NOT NULL,
  "block" varchar(80) NOT NULL,
  "impressions" integer NOT NULL DEFAULT 0,
  "clicks" integer NOT NULL DEFAULT 0,
  "conversions" integer NOT NULL DEFAULT 0,
  "revenue" numeric(12, 2) NOT NULL DEFAULT '0',
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "uq_cx_rec_daily" ON "cx_recommendation_daily" ("date", "block");

CREATE TABLE IF NOT EXISTS "cx_gift_finder_sessions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid REFERENCES "users"("id") ON DELETE set null,
  "guest_id" varchar(255),
  "answers" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "result_count" integer NOT NULL DEFAULT 0,
  "correlation_id" varchar(100),
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_cx_gift_sessions_user" ON "cx_gift_finder_sessions" ("user_id", "created_at");

CREATE TABLE IF NOT EXISTS "cx_consent_audit" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "user_id" uuid REFERENCES "users"("id") ON DELETE set null,
  "guest_id" varchar(255),
  "consent_type" varchar(50) NOT NULL,
  "granted" boolean NOT NULL,
  "source" varchar(50) NOT NULL DEFAULT 'preferences',
  "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_cx_consent_user" ON "cx_consent_audit" ("user_id", "created_at");

-- Seed configurable experience rules (no hardcoded personalization)
INSERT INTO "cx_experience_rules" ("slug", "name", "rule_type", "priority", "conditions", "actions")
VALUES
  ('homepage-continue-shopping', 'Show Continue Shopping', 'homepage_section', 10,
   '{"minViews": 1}'::jsonb, '{"section": "continue_shopping", "enabled": true}'::jsonb),
  ('homepage-wishlist-recs', 'Wishlist-based recommendations', 'homepage_section', 20,
   '{"hasWishlist": true}'::jsonb, '{"section": "based_on_wishlist", "enabled": true}'::jsonb),
  ('rec-ai-boost', 'AI recommendation boost for engaged users', 'recommendation', 30,
   '{"minEngagementScore": 50}'::jsonb, '{"preferAi": true, "boost": 1.2}'::jsonb),
  ('festival-seasonal', 'Festival seasonal picks', 'smart_collection', 40,
   '{"seasonal": true}'::jsonb, '{"collectionSlug": "festival-picks"}'::jsonb)
ON CONFLICT ("slug") DO NOTHING;

-- Seed smart collections
INSERT INTO "cx_smart_collections" ("slug", "name", "description", "strategy", "config", "sort_order")
VALUES
  ('recommended-for-you', 'Recommended For You', 'Personalized picks from your profile', 'recommended_for_you', '{}'::jsonb, 1),
  ('best-sellers', 'Best Sellers', 'Top selling toys', 'best_sellers', '{}'::jsonb, 2),
  ('trending', 'Trending', 'What shoppers love right now', 'trending', '{}'::jsonb, 3),
  ('new-arrivals', 'New Arrivals', 'Fresh toys just in', 'new_arrivals', '{}'::jsonb, 4),
  ('festival-picks', 'Festival Picks', 'Seasonal festival gifts', 'festival_picks', '{}'::jsonb, 5),
  ('budget-picks', 'Budget Picks', 'Great toys under budget', 'budget_picks', '{"maxPrice": 999}'::jsonb, 6),
  ('premium-picks', 'Premium Picks', 'Premium curated toys', 'premium_picks', '{"minPrice": 2000}'::jsonb, 7),
  ('learning-toys', 'Learning Toys', 'Educational play', 'learning_toys', '{"themes": ["learning"]}'::jsonb, 8),
  ('stem-collection', 'STEM Collection', 'Science, tech, engineering & math', 'stem', '{"themes": ["stem"]}'::jsonb, 9),
  ('age-based', 'Age Based Collection', 'Matched to preferred ages', 'age_based', '{}'::jsonb, 10)
ON CONFLICT ("slug") DO NOTHING;

-- AI prompts for CX features
INSERT INTO "ai_prompt_templates" ("slug", "name", "module", "description", "status")
VALUES
  ('cx.gift_finder', 'CX Gift Finder', 'cx', 'Gift recommendation from age/budget/occasion', 'active'),
  ('cx.shopping_assistant', 'CX Shopping Assistant', 'cx', 'Conversational toy shopping help', 'active'),
  ('cx.smart_collection', 'CX Smart Collection', 'cx', 'Generate smart collection product criteria', 'active'),
  ('cx.cross_sell', 'CX Cross Sell', 'cx', 'Cross-sell and upsell suggestions', 'active')
ON CONFLICT ("slug") DO NOTHING;
