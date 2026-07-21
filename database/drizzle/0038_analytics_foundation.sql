-- Phase 15.1 — Enterprise Analytics Foundation (Document 015)

-- Enhance event_tracking for gateway ingest
ALTER TABLE "event_tracking" ADD COLUMN IF NOT EXISTS "anonymous_id" varchar(100);
ALTER TABLE "event_tracking" ADD COLUMN IF NOT EXISTS "brand_id" uuid;
ALTER TABLE "event_tracking" ADD COLUMN IF NOT EXISTS "source_module" varchar(50) NOT NULL DEFAULT 'api';
ALTER TABLE "event_tracking" ADD COLUMN IF NOT EXISTS "idempotency_key" varchar(191);
ALTER TABLE "event_tracking" ADD COLUMN IF NOT EXISTS "event_version" integer NOT NULL DEFAULT 1;
ALTER TABLE "event_tracking" ADD COLUMN IF NOT EXISTS "processed_at" timestamptz;

CREATE INDEX IF NOT EXISTS "idx_event_tracking_source" ON "event_tracking" ("source_module", "occurred_at");
CREATE INDEX IF NOT EXISTS "idx_event_tracking_brand" ON "event_tracking" ("brand_id", "occurred_at");
CREATE INDEX IF NOT EXISTS "idx_event_tracking_unprocessed" ON "event_tracking" ("processed_at");
CREATE UNIQUE INDEX IF NOT EXISTS "uq_event_tracking_idempotency" ON "event_tracking" ("idempotency_key");

-- Config-driven metric definitions
CREATE TABLE IF NOT EXISTS "analytics_metric_definitions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "key" varchar(100) NOT NULL UNIQUE,
  "name" varchar(255) NOT NULL,
  "description" text,
  "category" varchar(50) NOT NULL,
  "aggregation" varchar(30) NOT NULL DEFAULT 'sum',
  "unit" varchar(30) NOT NULL DEFAULT 'count',
  "source_event" varchar(100),
  "formula" text,
  "is_active" boolean NOT NULL DEFAULT true,
  "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_analytics_metric_category" ON "analytics_metric_definitions" ("category");
CREATE INDEX IF NOT EXISTS "idx_analytics_metric_active" ON "analytics_metric_definitions" ("is_active");

-- Config-driven dashboard layouts
CREATE TABLE IF NOT EXISTS "analytics_dashboard_definitions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "slug" varchar(100) NOT NULL UNIQUE,
  "name" varchar(255) NOT NULL,
  "description" text,
  "dashboard_type" varchar(50) NOT NULL DEFAULT 'executive',
  "layout" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "is_active" boolean NOT NULL DEFAULT true,
  "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_analytics_dashboard_type" ON "analytics_dashboard_definitions" ("dashboard_type");
CREATE INDEX IF NOT EXISTS "idx_analytics_dashboard_active" ON "analytics_dashboard_definitions" ("is_active");

-- Generic daily KPI materialization
CREATE TABLE IF NOT EXISTS "analytics_kpi_daily" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "date" date NOT NULL,
  "metric_key" varchar(100) NOT NULL,
  "brand_id" uuid,
  "dimension_key" varchar(100) NOT NULL DEFAULT '_',
  "dimension_value" varchar(255) NOT NULL DEFAULT '_',
  "value" numeric(18, 4) NOT NULL DEFAULT '0',
  "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS "uq_analytics_kpi_daily" ON "analytics_kpi_daily" ("date", "metric_key", "dimension_key", "dimension_value");
CREATE INDEX IF NOT EXISTS "idx_analytics_kpi_date" ON "analytics_kpi_daily" ("date");
CREATE INDEX IF NOT EXISTS "idx_analytics_kpi_metric" ON "analytics_kpi_daily" ("metric_key", "date");
CREATE INDEX IF NOT EXISTS "idx_analytics_kpi_brand" ON "analytics_kpi_daily" ("brand_id", "date");

-- Seed core metric definitions (configuration-driven; no hardcoded report logic)
INSERT INTO "analytics_metric_definitions" ("key", "name", "description", "category", "aggregation", "unit", "source_event")
VALUES
  ('revenue', 'Revenue', 'Gross order revenue', 'executive', 'sum', 'currency', 'order.paid'),
  ('orders', 'Orders', 'Orders placed', 'executive', 'count', 'count', 'order.placed'),
  ('customers', 'Customers', 'Registered customers', 'executive', 'count', 'count', 'customer.registered'),
  ('aov', 'Average Order Value', 'Revenue / orders', 'executive', 'avg', 'currency', NULL),
  ('conversion_rate', 'Conversion Rate', 'Orders / sessions', 'executive', 'ratio', 'percent', NULL),
  ('product_views', 'Product Views', 'PDP views', 'product', 'count', 'count', 'product.viewed'),
  ('add_to_carts', 'Add to Carts', 'Cart add events', 'product', 'count', 'count', 'cart.item_added'),
  ('searches', 'Searches', 'Search queries performed', 'search', 'count', 'count', 'search.performed'),
  ('refunds', 'Refunds', 'Refunds issued', 'finance', 'count', 'count', 'refund.issued'),
  ('returns', 'Returns', 'Return requests', 'finance', 'count', 'count', 'return.requested')
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "analytics_dashboard_definitions" ("slug", "name", "description", "dashboard_type", "layout")
VALUES (
  'executive',
  'Executive Dashboard',
  'C-level KPIs for Khilona Junction',
  'executive',
  '{
    "cards": [
      {"metricKey": "revenue", "visualization": "card"},
      {"metricKey": "orders", "visualization": "card"},
      {"metricKey": "customers", "visualization": "card"},
      {"metricKey": "aov", "visualization": "card"},
      {"metricKey": "conversion_rate", "visualization": "card"}
    ],
    "charts": [
      {"metricKey": "revenue", "visualization": "line", "title": "Revenue Trend"},
      {"metricKey": "orders", "visualization": "bar", "title": "Orders"}
    ]
  }'::jsonb
)
ON CONFLICT ("slug") DO NOTHING;

INSERT INTO "analytics_dashboard_definitions" ("slug", "name", "description", "dashboard_type", "layout")
VALUES
  ('sales', 'Sales Analytics', 'Daily/weekly/monthly sales views', 'sales', '{"cards":[{"metricKey":"revenue"},{"metricKey":"orders"},{"metricKey":"aov"}]}'::jsonb),
  ('customers', 'Customer Analytics', 'Acquisition and retention', 'customers', '{"cards":[{"metricKey":"customers"},{"metricKey":"orders"}]}'::jsonb),
  ('products', 'Product Analytics', 'Views, carts, conversion', 'products', '{"cards":[{"metricKey":"product_views"},{"metricKey":"add_to_carts"}]}'::jsonb)
ON CONFLICT ("slug") DO NOTHING;

-- Permissions for Analytics Platform
INSERT INTO "permissions" ("id", "name", "module", "created_at", "updated_at")
SELECT gen_random_uuid(), v.name, 'analytics', now(), now()
FROM (VALUES
  ('analytics:write'),
  ('analytics:export'),
  ('analytics:manage')
) AS v(name)
WHERE NOT EXISTS (SELECT 1 FROM "permissions" p WHERE p.name = v.name);
