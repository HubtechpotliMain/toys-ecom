-- OMS Phase 9.4 — Analytics performance indexes

CREATE INDEX IF NOT EXISTS "idx_orders_created_at" ON "orders" ("created_at" DESC);
CREATE INDEX IF NOT EXISTS "idx_orders_payment_method_created" ON "orders" ("payment_method", "created_at");
CREATE INDEX IF NOT EXISTS "idx_orders_fulfillment_created" ON "orders" ("fulfillment_status", "created_at");
CREATE INDEX IF NOT EXISTS "idx_orders_payment_status_created" ON "orders" ("payment_status", "created_at");
CREATE INDEX IF NOT EXISTS "idx_orders_warehouse_status_created" ON "orders" ("warehouse_id", "status", "created_at");
CREATE INDEX IF NOT EXISTS "idx_orders_guest_email" ON "orders" ("guest_email");
CREATE INDEX IF NOT EXISTS "idx_orders_updated_at" ON "orders" ("updated_at");

CREATE INDEX IF NOT EXISTS "idx_packing_jobs_completed" ON "packing_jobs" ("completed_at") WHERE "completed_at" IS NOT NULL;
CREATE INDEX IF NOT EXISTS "idx_returns_received_qc" ON "returns" ("received_at", "qc_completed_at");
