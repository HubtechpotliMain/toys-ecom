-- Phase 14.4–14.6: templates enrichment, localization rows, preview tokens, analytics

CREATE TABLE IF NOT EXISTS "cms_page_translations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "page_id" uuid NOT NULL REFERENCES "pages"("id") ON DELETE cascade,
  "locale" varchar(10) NOT NULL,
  "title" varchar(255) NOT NULL,
  "slug" varchar(255) NOT NULL,
  "content" text DEFAULT '' NOT NULL,
  "blocks" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "excerpt" text,
  "meta_title" varchar(255),
  "meta_description" text,
  "status" varchar(30) DEFAULT 'draft' NOT NULL,
  "is_published" boolean DEFAULT false NOT NULL,
  "published_at" timestamp with time zone,
  "translation_status" varchar(30) DEFAULT 'draft' NOT NULL,
  "source_locale" varchar(10) DEFAULT 'en' NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "deleted_at" timestamp with time zone
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_cms_page_translations_page_locale"
  ON "cms_page_translations" ("page_id", "locale") WHERE "deleted_at" IS NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "uq_cms_page_translations_slug_locale"
  ON "cms_page_translations" ("slug", "locale") WHERE "deleted_at" IS NULL;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_cms_page_translations_locale"
  ON "cms_page_translations" ("locale", "is_published");
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "cms_preview_tokens" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "token" varchar(64) NOT NULL UNIQUE,
  "page_id" uuid NOT NULL REFERENCES "pages"("id") ON DELETE cascade,
  "locale" varchar(10) DEFAULT 'en',
  "expires_at" timestamp with time zone NOT NULL,
  "created_by" uuid,
  "max_views" integer,
  "view_count" integer DEFAULT 0 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_cms_preview_tokens_page"
  ON "cms_preview_tokens" ("page_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_cms_preview_tokens_expires"
  ON "cms_preview_tokens" ("expires_at");
--> statement-breakpoint

CREATE TABLE IF NOT EXISTS "cms_content_events" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "entity_type" varchar(50) NOT NULL,
  "entity_id" uuid NOT NULL,
  "event_type" varchar(50) NOT NULL,
  "locale" varchar(10) DEFAULT 'en',
  "path" varchar(500),
  "session_id" varchar(100),
  "user_id" uuid,
  "meta" jsonb DEFAULT '{}'::jsonb,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_cms_content_events_entity"
  ON "cms_content_events" ("entity_type", "entity_id", "created_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_cms_content_events_type"
  ON "cms_content_events" ("event_type", "created_at");
--> statement-breakpoint

-- Seed landing / campaign templates (idempotent)
INSERT INTO "cms_templates" ("name", "slug", "description", "page_type", "blocks", "is_active")
VALUES
  (
    'Landing — Hero + Products',
    'landing-hero-products',
    'Campaign landing with hero, product rail, and CTA',
    'landing',
    '[
      {"id":"t_hero","componentKey":"hero_banner","props":{"title":"Campaign headline","subtitle":"Supporting copy","ctaText":"Shop now","ctaLink":"/explore"},"sortOrder":0,"visibility":{"desktop":true,"tablet":true,"mobile":true}},
      {"id":"t_rail","componentKey":"product_rail","props":{"title":"Featured picks","source":"featured","limit":8},"sortOrder":1},
      {"id":"t_cta","componentKey":"image_banner","props":{"imageUrl":"","linkUrl":"/explore","alt":"Campaign"},"sortOrder":2}
    ]'::jsonb,
    true
  ),
  (
    'Campaign — Countdown',
    'campaign-countdown',
    'Time-boxed campaign with countdown and newsletter capture',
    'campaign',
    '[
      {"id":"c_hero","componentKey":"hero_banner","props":{"title":"Limited time offer","subtitle":"Ends soon","ctaText":"Grab deals","ctaLink":"/explore"},"sortOrder":0},
      {"id":"c_count","componentKey":"countdown","props":{"title":"Sale ends in","endsAt":""},"sortOrder":1},
      {"id":"c_news","componentKey":"newsletter","props":{"heading":"Get drop alerts","subtitle":""},"sortOrder":2}
    ]'::jsonb,
    true
  ),
  (
    'Homepage — Core sections',
    'homepage-core',
    'CMS-driven homepage skeleton matching storefront sections',
    'homepage',
    '[
      {"id":"h_hero","componentKey":"hero_banner","props":{"title":"Toys for every imagination","subtitle":"Premium toys delivered across India","ctaText":"Shop now","ctaLink":"/explore"},"sortOrder":0},
      {"id":"h_cat","componentKey":"shop_by_category","props":{"heading":"Shop by Category"},"sortOrder":1},
      {"id":"h_feat","componentKey":"product_rail","props":{"title":"Featured","source":"featured","limit":8},"sortOrder":2},
      {"id":"h_brands","componentKey":"brand_strip","props":{"title":"Top brands"},"sortOrder":3},
      {"id":"h_coll","componentKey":"featured_collections","props":{"title":"Collections"},"sortOrder":4},
      {"id":"h_news","componentKey":"newsletter","props":{"heading":"Join the fun"},"sortOrder":5}
    ]'::jsonb,
    true
  )
ON CONFLICT ("slug") DO NOTHING;
