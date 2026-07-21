-- Phase 15.2–15.4 — Dashboards enrichment seed, Report Builder, Forecasting (Document 015)

-- Enrich dashboard layouts for 15.2
UPDATE "analytics_dashboard_definitions"
SET "layout" = '{
  "cards": [
    {"metricKey": "revenue", "visualization": "card", "label": "Revenue"},
    {"metricKey": "orders", "visualization": "card", "label": "Orders"},
    {"metricKey": "customers", "visualization": "card", "label": "Customers"},
    {"metricKey": "aov", "visualization": "card", "label": "AOV"},
    {"metricKey": "conversion_rate", "visualization": "card", "label": "Conversion"},
    {"metricKey": "refunds", "visualization": "card", "label": "Refunds"},
    {"metricKey": "returns", "visualization": "card", "label": "Returns"}
  ],
  "charts": [
    {"metricKey": "revenue", "visualization": "line", "title": "Revenue Trend"},
    {"metricKey": "orders", "visualization": "bar", "title": "Orders"}
  ],
  "sections": ["top_categories", "top_products", "top_brands", "repeat_customers"]
}'::jsonb,
"updated_at" = now()
WHERE "slug" = 'executive';

UPDATE "analytics_dashboard_definitions"
SET "layout" = '{
  "cards": [
    {"metricKey": "revenue", "visualization": "card"},
    {"metricKey": "orders", "visualization": "card"},
    {"metricKey": "aov", "visualization": "card"}
  ],
  "charts": [
    {"metricKey": "revenue", "visualization": "line", "title": "Daily Sales"},
    {"metricKey": "orders", "visualization": "bar", "title": "Order Volume"}
  ],
  "sections": ["sales_by_category", "sales_by_brand", "top_products", "period_compare"]
}'::jsonb,
"updated_at" = now()
WHERE "slug" = 'sales';

UPDATE "analytics_dashboard_definitions"
SET "layout" = '{
  "cards": [
    {"metricKey": "customers", "visualization": "card"},
    {"metricKey": "orders", "visualization": "card"},
    {"metricKey": "aov", "visualization": "card"}
  ],
  "sections": ["acquisition", "repeat_rate", "top_customers", "new_vs_returning"]
}'::jsonb,
"updated_at" = now()
WHERE "slug" = 'customers';

UPDATE "analytics_dashboard_definitions"
SET "layout" = '{
  "cards": [
    {"metricKey": "product_views", "visualization": "card"},
    {"metricKey": "add_to_carts", "visualization": "card"},
    {"metricKey": "orders", "visualization": "card"}
  ],
  "sections": ["best_sellers", "slow_movers", "most_viewed", "high_return"]
}'::jsonb,
"updated_at" = now()
WHERE "slug" = 'products';

-- Report definitions (config-driven)
CREATE TABLE IF NOT EXISTS "analytics_report_definitions" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "slug" varchar(120) NOT NULL UNIQUE,
  "name" varchar(255) NOT NULL,
  "description" text,
  "config" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_by" uuid,
  "is_system" boolean NOT NULL DEFAULT false,
  "is_active" boolean NOT NULL DEFAULT true,
  "metadata" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_analytics_report_active" ON "analytics_report_definitions" ("is_active");
CREATE INDEX IF NOT EXISTS "idx_analytics_report_created_by" ON "analytics_report_definitions" ("created_by");

CREATE TABLE IF NOT EXISTS "analytics_saved_reports" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "report_definition_id" uuid NOT NULL REFERENCES "analytics_report_definitions"("id") ON DELETE CASCADE,
  "name" varchar(255) NOT NULL,
  "admin_user_id" uuid NOT NULL,
  "params" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_analytics_saved_admin" ON "analytics_saved_reports" ("admin_user_id");
CREATE INDEX IF NOT EXISTS "idx_analytics_saved_report" ON "analytics_saved_reports" ("report_definition_id");

CREATE TABLE IF NOT EXISTS "analytics_scheduled_reports" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "report_definition_id" uuid NOT NULL REFERENCES "analytics_report_definitions"("id") ON DELETE CASCADE,
  "name" varchar(255) NOT NULL,
  "cron_expression" varchar(100) NOT NULL DEFAULT '0 8 * * 1',
  "timezone" varchar(64) NOT NULL DEFAULT 'Asia/Kolkata',
  "format" varchar(20) NOT NULL DEFAULT 'csv',
  "recipients" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "params" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "is_active" boolean NOT NULL DEFAULT true,
  "last_run_at" timestamptz,
  "next_run_at" timestamptz,
  "created_by" uuid,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_analytics_scheduled_active" ON "analytics_scheduled_reports" ("is_active", "next_run_at");
CREATE INDEX IF NOT EXISTS "idx_analytics_scheduled_report" ON "analytics_scheduled_reports" ("report_definition_id");

CREATE TABLE IF NOT EXISTS "analytics_export_jobs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "job_type" varchar(50) NOT NULL DEFAULT 'report',
  "report_definition_id" uuid REFERENCES "analytics_report_definitions"("id") ON DELETE SET NULL,
  "format" varchar(20) NOT NULL DEFAULT 'csv',
  "status" varchar(30) NOT NULL DEFAULT 'pending',
  "params" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "result_meta" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "error_message" text,
  "requested_by" uuid,
  "completed_at" timestamptz,
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_analytics_export_status" ON "analytics_export_jobs" ("status", "created_at");
CREATE INDEX IF NOT EXISTS "idx_analytics_export_requester" ON "analytics_export_jobs" ("requested_by");

-- Forecasts (15.4)
CREATE TABLE IF NOT EXISTS "analytics_forecasts" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "forecast_type" varchar(50) NOT NULL,
  "horizon_days" integer NOT NULL DEFAULT 30,
  "model" varchar(50) NOT NULL DEFAULT 'moving_average',
  "status" varchar(30) NOT NULL DEFAULT 'ready',
  "brand_id" uuid,
  "series" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "summary" jsonb NOT NULL DEFAULT '{}'::jsonb,
  "generated_at" timestamptz NOT NULL DEFAULT now(),
  "created_at" timestamptz NOT NULL DEFAULT now(),
  "updated_at" timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS "idx_analytics_forecast_type" ON "analytics_forecasts" ("forecast_type", "generated_at");
CREATE INDEX IF NOT EXISTS "idx_analytics_forecast_brand" ON "analytics_forecasts" ("brand_id");

-- Seed system report definitions
INSERT INTO "analytics_report_definitions" ("slug", "name", "description", "is_system", "config")
VALUES
  (
    'sales-summary',
    'Sales Summary',
    'Revenue, orders, AOV by date',
    true,
    '{"metrics":["revenue","orders","aov"],"dimensions":["date"],"defaultRangeDays":30,"visualization":"table"}'::jsonb
  ),
  (
    'sales-by-category',
    'Sales by Category',
    'Revenue and units grouped by category',
    true,
    '{"metrics":["revenue","units"],"dimensions":["category"],"defaultRangeDays":30,"visualization":"bar"}'::jsonb
  ),
  (
    'sales-by-brand',
    'Sales by Brand',
    'Revenue and units grouped by brand',
    true,
    '{"metrics":["revenue","units"],"dimensions":["brand"],"defaultRangeDays":30,"visualization":"bar"}'::jsonb
  ),
  (
    'top-products',
    'Top Products',
    'Best selling products by revenue',
    true,
    '{"metrics":["revenue","units"],"dimensions":["product"],"defaultRangeDays":30,"limit":50,"visualization":"table"}'::jsonb
  ),
  (
    'customer-acquisition',
    'Customer Acquisition',
    'New customers over time',
    true,
    '{"metrics":["customers"],"dimensions":["date"],"defaultRangeDays":90,"visualization":"line"}'::jsonb
  ),
  (
    'product-funnel',
    'Product Funnel',
    'Views, carts, purchases',
    true,
    '{"metrics":["product_views","add_to_carts","orders"],"dimensions":["date"],"defaultRangeDays":30,"visualization":"funnel"}'::jsonb
  )
ON CONFLICT ("slug") DO NOTHING;

-- Extra metrics for dashboards / forecasts
INSERT INTO "analytics_metric_definitions" ("key", "name", "description", "category", "aggregation", "unit", "source_event")
VALUES
  ('inventory_value', 'Inventory Value', 'On-hand inventory at cost', 'inventory', 'sum', 'currency', NULL),
  ('demand_units', 'Demand Units', 'Units sold (demand signal)', 'forecast', 'sum', 'count', 'order.placed'),
  ('gross_profit', 'Gross Profit', 'Revenue minus COGS estimate', 'finance', 'sum', 'currency', NULL),
  ('repeat_customers', 'Repeat Customers', 'Customers with 2+ orders', 'customers', 'count', 'count', NULL)
ON CONFLICT ("key") DO NOTHING;
