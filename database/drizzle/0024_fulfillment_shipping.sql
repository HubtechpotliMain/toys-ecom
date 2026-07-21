-- OMS Phase 9.2 — Fulfillment & Shipping

ALTER TABLE "shiprocket_orders" ADD COLUMN IF NOT EXISTS "warehouse_id" uuid REFERENCES "warehouses"("id");
ALTER TABLE "shiprocket_orders" ADD COLUMN IF NOT EXISTS "courier_id" varchar(50);
ALTER TABLE "shiprocket_orders" ADD COLUMN IF NOT EXISTS "manifest_url" text;
ALTER TABLE "shiprocket_orders" ADD COLUMN IF NOT EXISTS "tracking_url" text;
ALTER TABLE "shiprocket_orders" ADD COLUMN IF NOT EXISTS "package_weight_kg" numeric(8, 3);
ALTER TABLE "shiprocket_orders" ADD COLUMN IF NOT EXISTS "length_cm" numeric(8, 2);
ALTER TABLE "shiprocket_orders" ADD COLUMN IF NOT EXISTS "breadth_cm" numeric(8, 2);
ALTER TABLE "shiprocket_orders" ADD COLUMN IF NOT EXISTS "height_cm" numeric(8, 2);
ALTER TABLE "shiprocket_orders" ADD COLUMN IF NOT EXISTS "shipped_at" timestamp with time zone;

CREATE INDEX IF NOT EXISTS "idx_shiprocket_orders_status" ON "shiprocket_orders" ("status");

CREATE TABLE IF NOT EXISTS "packing_jobs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "order_id" uuid NOT NULL REFERENCES "orders"("id") ON DELETE CASCADE,
  "warehouse_id" uuid REFERENCES "warehouses"("id"),
  "status" varchar(30) DEFAULT 'queued' NOT NULL,
  "packed_by" uuid,
  "started_at" timestamp with time zone,
  "completed_at" timestamp with time zone,
  "package_weight_kg" numeric(8, 3),
  "length_cm" numeric(8, 2),
  "breadth_cm" numeric(8, 2),
  "height_cm" numeric(8, 2),
  "quality_checked" boolean DEFAULT false NOT NULL,
  "notes" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_packing_jobs_order" ON "packing_jobs" ("order_id");
CREATE INDEX IF NOT EXISTS "idx_packing_jobs_status" ON "packing_jobs" ("status");
CREATE INDEX IF NOT EXISTS "idx_packing_jobs_warehouse" ON "packing_jobs" ("warehouse_id");

CREATE TABLE IF NOT EXISTS "packing_job_items" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "packing_job_id" uuid NOT NULL REFERENCES "packing_jobs"("id") ON DELETE CASCADE,
  "order_item_id" uuid NOT NULL,
  "variant_id" uuid NOT NULL REFERENCES "product_variants"("id"),
  "quantity_expected" integer NOT NULL,
  "quantity_packed" integer DEFAULT 0 NOT NULL,
  "checked" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_packing_job_items_job" ON "packing_job_items" ("packing_job_id");
