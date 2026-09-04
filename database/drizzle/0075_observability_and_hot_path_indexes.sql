-- September 2026 production hardening pass. Every statement is idempotent
-- and additive; nothing here rewrites or removes data.

-- ─── 1. Query observability ───────────────────────────────────────────────────
-- Railway preloads pg_stat_statements (shared_preload_libraries) but the
-- extension was never created, so per-statement timings were invisible.
CREATE EXTENSION IF NOT EXISTS pg_stat_statements;
--> statement-breakpoint

-- ─── 2. Search fallback readiness ─────────────────────────────────────────────
-- With Meilisearch disabled, storefront search runs `products.name ILIKE '%q%'`,
-- which is a sequential scan. Fine at ~230 products; a trigram index keeps it
-- an index scan at 5,000+ without changing the query.
CREATE EXTENSION IF NOT EXISTS pg_trgm;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_products_name_trgm" ON "products" USING gin ("name" gin_trgm_ops);
--> statement-breakpoint

-- ─── 3. Foreign keys on hot paths without a leading index ─────────────────────
-- Found with pg_constraint/pg_index on the production database. recently_viewed
-- had 459 sequential scans on a 2 MB table; the rest are cascade/lookup paths in
-- cart, wishlist, media, sessions, refunds and inventory.
CREATE INDEX IF NOT EXISTS "idx_recently_viewed_product" ON "recently_viewed" ("product_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_cart_items_variant" ON "cart_items" ("variant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_wishlist_items_variant" ON "wishlist_items" ("variant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_product_media_variant" ON "product_media" ("variant_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_sessions_refresh_token" ON "sessions" ("refresh_token_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_reserved_stock_warehouse" ON "reserved_stock" ("warehouse_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_inventory_locations_location" ON "inventory_locations" ("location_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_media_processing_jobs_asset" ON "media_processing_jobs" ("asset_id");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_refunds_payment" ON "refunds" ("payment_id");
--> statement-breakpoint

-- ─── 4. Browser error reports ─────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS "performance_client_errors" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "fingerprint" varchar(64) NOT NULL,
  "message" varchar(500) NOT NULL,
  "source" varchar(40) DEFAULT 'window' NOT NULL,
  "path" varchar(255),
  "digest" varchar(64),
  "stack" text,
  "user_agent" varchar(255),
  "captured_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_perf_client_errors_captured" ON "performance_client_errors" ("captured_at");
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "idx_perf_client_errors_fingerprint" ON "performance_client_errors" ("fingerprint", "captured_at");
