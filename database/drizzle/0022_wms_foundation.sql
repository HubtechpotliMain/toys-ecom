-- WMS Foundation Migration
-- Extends warehouses, inventory_locations, stock_history, purchase_entries
-- Adds enterprise WMS tables

-- Extend warehouses
ALTER TABLE "warehouses" ADD COLUMN IF NOT EXISTS "country" varchar(2);
ALTER TABLE "warehouses" ADD COLUMN IF NOT EXISTS "state" varchar(100);
ALTER TABLE "warehouses" ADD COLUMN IF NOT EXISTS "city" varchar(100);
ALTER TABLE "warehouses" ADD COLUMN IF NOT EXISTS "pincode" varchar(10);
ALTER TABLE "warehouses" ADD COLUMN IF NOT EXISTS "manager" varchar(100);
ALTER TABLE "warehouses" ADD COLUMN IF NOT EXISTS "phone" varchar(20);
ALTER TABLE "warehouses" ADD COLUMN IF NOT EXISTS "email" varchar(255);
ALTER TABLE "warehouses" ADD COLUMN IF NOT EXISTS "working_hours" jsonb DEFAULT '{}' NOT NULL;
ALTER TABLE "warehouses" ADD COLUMN IF NOT EXISTS "warehouse_type" varchar(30) DEFAULT 'fulfillment' NOT NULL;
ALTER TABLE "warehouses" ADD COLUMN IF NOT EXISTS "status" varchar(20) DEFAULT 'active' NOT NULL;
ALTER TABLE "warehouses" ADD COLUMN IF NOT EXISTS "priority" integer DEFAULT 0 NOT NULL;

CREATE INDEX IF NOT EXISTS "idx_warehouses_type" ON "warehouses" ("warehouse_type");
CREATE INDEX IF NOT EXISTS "idx_warehouses_status" ON "warehouses" ("status");

-- Extend inventory_locations (warehouse stock)
ALTER TABLE "inventory_locations" ADD COLUMN IF NOT EXISTS "location_id" uuid;
ALTER TABLE "inventory_locations" ADD COLUMN IF NOT EXISTS "reserved_quantity" integer DEFAULT 0 NOT NULL;
ALTER TABLE "inventory_locations" ADD COLUMN IF NOT EXISTS "incoming_quantity" integer DEFAULT 0 NOT NULL;
ALTER TABLE "inventory_locations" ADD COLUMN IF NOT EXISTS "damaged_quantity" integer DEFAULT 0 NOT NULL;
ALTER TABLE "inventory_locations" ADD COLUMN IF NOT EXISTS "returned_quantity" integer DEFAULT 0 NOT NULL;
ALTER TABLE "inventory_locations" ADD COLUMN IF NOT EXISTS "blocked_quantity" integer DEFAULT 0 NOT NULL;
ALTER TABLE "inventory_locations" ADD COLUMN IF NOT EXISTS "transit_quantity" integer DEFAULT 0 NOT NULL;
ALTER TABLE "inventory_locations" ADD COLUMN IF NOT EXISTS "min_stock" integer DEFAULT 0 NOT NULL;
ALTER TABLE "inventory_locations" ADD COLUMN IF NOT EXISTS "max_stock" integer;
ALTER TABLE "inventory_locations" ADD COLUMN IF NOT EXISTS "reorder_point" integer;
ALTER TABLE "inventory_locations" ADD COLUMN IF NOT EXISTS "safety_stock" integer;
ALTER TABLE "inventory_locations" ADD COLUMN IF NOT EXISTS "version" integer DEFAULT 1 NOT NULL;

CREATE INDEX IF NOT EXISTS "idx_inventory_locations_variant" ON "inventory_locations" ("variant_id");

-- Extend stock_history
ALTER TABLE "stock_history" ADD COLUMN IF NOT EXISTS "stock_bucket" varchar(30) DEFAULT 'available' NOT NULL;
ALTER TABLE "stock_history" ADD COLUMN IF NOT EXISTS "reason" varchar(100);
ALTER TABLE "stock_history" ADD COLUMN IF NOT EXISTS "old_values" jsonb;
ALTER TABLE "stock_history" ADD COLUMN IF NOT EXISTS "new_values" jsonb;
ALTER TABLE "stock_history" ADD COLUMN IF NOT EXISTS "ip_address" varchar(45);
ALTER TABLE "stock_history" ADD COLUMN IF NOT EXISTS "user_agent" text;

CREATE INDEX IF NOT EXISTS "idx_stock_history_warehouse" ON "stock_history" ("warehouse_id");
CREATE INDEX IF NOT EXISTS "idx_stock_history_type" ON "stock_history" ("change_type");

-- Extend reserved_stock
ALTER TABLE "reserved_stock" ADD COLUMN IF NOT EXISTS "warehouse_id" uuid REFERENCES "warehouses"("id");

-- Extend purchase_entries
ALTER TABLE "purchase_entries" ADD COLUMN IF NOT EXISTS "supplier_id" uuid;
ALTER TABLE "purchase_entries" ADD COLUMN IF NOT EXISTS "expected_delivery_at" timestamp with time zone;
ALTER TABLE "purchase_entries" ADD COLUMN IF NOT EXISTS "approved_at" timestamp with time zone;
ALTER TABLE "purchase_entries" ADD COLUMN IF NOT EXISTS "approved_by" uuid;
ALTER TABLE "purchase_entries" ALTER COLUMN "status" SET DEFAULT 'pending';
ALTER TABLE "purchase_entries" ALTER COLUMN "received_at" DROP NOT NULL;
ALTER TABLE "purchase_entries" ALTER COLUMN "received_at" DROP DEFAULT;

CREATE INDEX IF NOT EXISTS "idx_purchase_entries_supplier" ON "purchase_entries" ("supplier_id");
CREATE INDEX IF NOT EXISTS "idx_purchase_entries_status" ON "purchase_entries" ("status");

-- Warehouse locations (bin-level)
CREATE TABLE IF NOT EXISTS "warehouse_locations" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "warehouse_id" uuid NOT NULL REFERENCES "warehouses"("id") ON DELETE CASCADE,
  "zone" varchar(50),
  "rack" varchar(50),
  "shelf" varchar(50),
  "bin" varchar(50),
  "location_code" varchar(50) NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "deleted_at" timestamp with time zone
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_warehouse_location_code" ON "warehouse_locations" ("warehouse_id", "location_code");
CREATE INDEX IF NOT EXISTS "idx_warehouse_locations_warehouse" ON "warehouse_locations" ("warehouse_id");

-- Suppliers
CREATE TABLE IF NOT EXISTS "suppliers" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "name" varchar(255) NOT NULL,
  "code" varchar(50) NOT NULL UNIQUE,
  "contact_name" varchar(100),
  "email" varchar(255),
  "phone" varchar(20),
  "gst_number" varchar(20),
  "address" jsonb DEFAULT '{}' NOT NULL,
  "lead_time_days" integer DEFAULT 7 NOT NULL,
  "payment_terms" varchar(100),
  "rating" numeric(3, 2),
  "is_active" boolean DEFAULT true NOT NULL,
  "notes" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL,
  "deleted_at" timestamp with time zone
);

CREATE INDEX IF NOT EXISTS "idx_suppliers_name" ON "suppliers" ("name");
CREATE INDEX IF NOT EXISTS "idx_suppliers_active" ON "suppliers" ("is_active");

-- Supplier products
CREATE TABLE IF NOT EXISTS "supplier_products" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "supplier_id" uuid NOT NULL REFERENCES "suppliers"("id") ON DELETE CASCADE,
  "variant_id" uuid NOT NULL REFERENCES "product_variants"("id") ON DELETE CASCADE,
  "supplier_sku" varchar(100),
  "unit_cost" numeric(12, 2),
  "lead_time_days" integer,
  "min_order_qty" integer,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_supplier_variant" ON "supplier_products" ("supplier_id", "variant_id");
CREATE INDEX IF NOT EXISTS "idx_supplier_products_supplier" ON "supplier_products" ("supplier_id");

-- Stock transfers
CREATE TABLE IF NOT EXISTS "stock_transfers" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "transfer_number" varchar(50) NOT NULL UNIQUE,
  "from_warehouse_id" uuid NOT NULL REFERENCES "warehouses"("id"),
  "to_warehouse_id" uuid NOT NULL REFERENCES "warehouses"("id"),
  "status" varchar(30) DEFAULT 'requested' NOT NULL,
  "requested_by" uuid,
  "approved_by" uuid,
  "approved_at" timestamp with time zone,
  "shipped_at" timestamp with time zone,
  "received_at" timestamp with time zone,
  "notes" text,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_stock_transfers_from" ON "stock_transfers" ("from_warehouse_id");
CREATE INDEX IF NOT EXISTS "idx_stock_transfers_to" ON "stock_transfers" ("to_warehouse_id");
CREATE INDEX IF NOT EXISTS "idx_stock_transfers_status" ON "stock_transfers" ("status");

-- Stock transfer items
CREATE TABLE IF NOT EXISTS "stock_transfer_items" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "transfer_id" uuid NOT NULL REFERENCES "stock_transfers"("id") ON DELETE CASCADE,
  "variant_id" uuid NOT NULL REFERENCES "product_variants"("id"),
  "quantity_requested" integer NOT NULL,
  "quantity_shipped" integer,
  "quantity_received" integer,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_stock_transfer_items_transfer" ON "stock_transfer_items" ("transfer_id");

-- Stock adjustments
CREATE TABLE IF NOT EXISTS "stock_adjustments" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "adjustment_number" varchar(50) NOT NULL UNIQUE,
  "warehouse_id" uuid NOT NULL REFERENCES "warehouses"("id"),
  "variant_id" uuid NOT NULL REFERENCES "product_variants"("id"),
  "stock_bucket" varchar(30) DEFAULT 'available' NOT NULL,
  "quantity_change" integer NOT NULL,
  "reason" varchar(50) NOT NULL,
  "notes" text,
  "status" varchar(20) DEFAULT 'completed' NOT NULL,
  "created_by" uuid,
  "approved_by" uuid,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_stock_adjustments_warehouse" ON "stock_adjustments" ("warehouse_id");
CREATE INDEX IF NOT EXISTS "idx_stock_adjustments_variant" ON "stock_adjustments" ("variant_id");
CREATE INDEX IF NOT EXISTS "idx_stock_adjustments_reason" ON "stock_adjustments" ("reason");

-- Stock batches (expiry/lot tracking)
CREATE TABLE IF NOT EXISTS "stock_batches" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "warehouse_id" uuid NOT NULL REFERENCES "warehouses"("id") ON DELETE CASCADE,
  "variant_id" uuid NOT NULL REFERENCES "product_variants"("id") ON DELETE CASCADE,
  "batch_number" varchar(100) NOT NULL,
  "lot_number" varchar(100),
  "quantity" integer DEFAULT 0 NOT NULL,
  "manufacturing_date" timestamp with time zone,
  "expiry_date" timestamp with time zone,
  "location_id" uuid REFERENCES "warehouse_locations"("id"),
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_stock_batches_warehouse_variant" ON "stock_batches" ("warehouse_id", "variant_id");
CREATE INDEX IF NOT EXISTS "idx_stock_batches_expiry" ON "stock_batches" ("expiry_date");
CREATE INDEX IF NOT EXISTS "idx_stock_batches_batch" ON "stock_batches" ("batch_number");

-- Product barcodes
CREATE TABLE IF NOT EXISTS "product_barcodes" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "variant_id" uuid NOT NULL REFERENCES "product_variants"("id") ON DELETE CASCADE,
  "barcode" varchar(100) NOT NULL UNIQUE,
  "barcode_type" varchar(20) DEFAULT 'custom' NOT NULL,
  "is_primary" boolean DEFAULT false NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_product_barcodes_variant" ON "product_barcodes" ("variant_id");

-- Product bundles
CREATE TABLE IF NOT EXISTS "product_bundles" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "bundle_variant_id" uuid NOT NULL UNIQUE REFERENCES "product_variants"("id") ON DELETE CASCADE,
  "name" varchar(255) NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_product_bundles_variant" ON "product_bundles" ("bundle_variant_id");

CREATE TABLE IF NOT EXISTS "product_bundle_items" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "bundle_id" uuid NOT NULL REFERENCES "product_bundles"("id") ON DELETE CASCADE,
  "variant_id" uuid NOT NULL REFERENCES "product_variants"("id"),
  "quantity" integer DEFAULT 1 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_bundle_item" ON "product_bundle_items" ("bundle_id", "variant_id");
CREATE INDEX IF NOT EXISTS "idx_product_bundle_items_bundle" ON "product_bundle_items" ("bundle_id");

-- Product kits
CREATE TABLE IF NOT EXISTS "product_kits" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "kit_variant_id" uuid NOT NULL UNIQUE REFERENCES "product_variants"("id") ON DELETE CASCADE,
  "name" varchar(255) NOT NULL,
  "is_active" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_product_kits_variant" ON "product_kits" ("kit_variant_id");

CREATE TABLE IF NOT EXISTS "product_kit_items" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "kit_id" uuid NOT NULL REFERENCES "product_kits"("id") ON DELETE CASCADE,
  "variant_id" uuid NOT NULL REFERENCES "product_variants"("id"),
  "quantity" integer DEFAULT 1 NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS "uq_kit_item" ON "product_kit_items" ("kit_id", "variant_id");
CREATE INDEX IF NOT EXISTS "idx_product_kit_items_kit" ON "product_kit_items" ("kit_id");

-- Inventory import jobs
CREATE TABLE IF NOT EXISTS "inventory_import_jobs" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "file_name" varchar(255) NOT NULL,
  "status" varchar(30) DEFAULT 'pending' NOT NULL,
  "total_rows" integer DEFAULT 0 NOT NULL,
  "processed_rows" integer DEFAULT 0 NOT NULL,
  "error_rows" integer DEFAULT 0 NOT NULL,
  "preview_data" jsonb,
  "error_log" jsonb,
  "rollback_data" jsonb,
  "created_by" uuid,
  "completed_at" timestamp with time zone,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL,
  "updated_at" timestamp with time zone DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS "idx_inventory_import_jobs_status" ON "inventory_import_jobs" ("status");

-- FK for inventory_locations.location_id
DO $$ BEGIN
  ALTER TABLE "inventory_locations" ADD CONSTRAINT "inventory_locations_location_id_fk"
    FOREIGN KEY ("location_id") REFERENCES "warehouse_locations"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- FK for purchase_entries.supplier_id
DO $$ BEGIN
  ALTER TABLE "purchase_entries" ADD CONSTRAINT "purchase_entries_supplier_id_fk"
    FOREIGN KEY ("supplier_id") REFERENCES "suppliers"("id") ON DELETE SET NULL;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
