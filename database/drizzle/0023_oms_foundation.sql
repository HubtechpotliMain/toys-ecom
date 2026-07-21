-- OMS Foundation Migration (Phase 9.1)
-- Extends orders, order_items, order_status_history for enterprise lifecycle

-- Orders extensions
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "warehouse_id" uuid;
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "channel" varchar(30) DEFAULT 'web' NOT NULL;
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "tags" jsonb DEFAULT '[]' NOT NULL;
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "cancelled_at" timestamp with time zone;
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "completed_at" timestamp with time zone;

CREATE INDEX IF NOT EXISTS "idx_orders_payment_status" ON "orders" ("payment_status");
CREATE INDEX IF NOT EXISTS "idx_orders_warehouse" ON "orders" ("warehouse_id");
CREATE INDEX IF NOT EXISTS "idx_orders_channel" ON "orders" ("channel");

-- Order items extensions
ALTER TABLE "order_items" ADD COLUMN IF NOT EXISTS "discount_amount" numeric(12, 2) DEFAULT '0' NOT NULL;
ALTER TABLE "order_items" ADD COLUMN IF NOT EXISTS "warehouse_id" uuid;
ALTER TABLE "order_items" ADD COLUMN IF NOT EXISTS "reserved_quantity" integer DEFAULT 0 NOT NULL;
ALTER TABLE "order_items" ADD COLUMN IF NOT EXISTS "shipped_quantity" integer DEFAULT 0 NOT NULL;
ALTER TABLE "order_items" ADD COLUMN IF NOT EXISTS "returned_quantity" integer DEFAULT 0 NOT NULL;
ALTER TABLE "order_items" ADD COLUMN IF NOT EXISTS "refunded_quantity" integer DEFAULT 0 NOT NULL;

CREATE INDEX IF NOT EXISTS "idx_order_items_warehouse" ON "order_items" ("warehouse_id");

-- Order status history (timeline) extensions
ALTER TABLE "order_status_history" ADD COLUMN IF NOT EXISTS "event_type" varchar(30) DEFAULT 'status_change' NOT NULL;
ALTER TABLE "order_status_history" ADD COLUMN IF NOT EXISTS "payment_status_from" varchar(30);
ALTER TABLE "order_status_history" ADD COLUMN IF NOT EXISTS "payment_status_to" varchar(30);
ALTER TABLE "order_status_history" ADD COLUMN IF NOT EXISTS "fulfillment_status_from" varchar(30);
ALTER TABLE "order_status_history" ADD COLUMN IF NOT EXISTS "fulfillment_status_to" varchar(30);
ALTER TABLE "order_status_history" ADD COLUMN IF NOT EXISTS "actor_type" varchar(20) DEFAULT 'system' NOT NULL;
ALTER TABLE "order_status_history" ADD COLUMN IF NOT EXISTS "actor_id" uuid;
ALTER TABLE "order_status_history" ADD COLUMN IF NOT EXISTS "metadata" jsonb DEFAULT '{}' NOT NULL;
ALTER TABLE "order_status_history" ADD COLUMN IF NOT EXISTS "ip_address" varchar(45);

CREATE INDEX IF NOT EXISTS "idx_order_status_history_event" ON "order_status_history" ("event_type");

-- Backfill reserved_quantity from quantity for pending/confirmed unfulfilled orders
UPDATE "order_items" oi
SET "reserved_quantity" = oi."quantity"
FROM "orders" o
WHERE oi."order_id" = o."id"
  AND o."status" IN ('pending', 'confirmed', 'processing')
  AND o."fulfillment_status" = 'unfulfilled'
  AND oi."reserved_quantity" = 0;
