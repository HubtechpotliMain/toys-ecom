-- Rename guest_email to guest_phone: phone is now the primary guest identifier
-- 1. Rename the column (idempotent: IF EXISTS guards the table check)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'orders'
  ) THEN
    ALTER TABLE "orders" RENAME COLUMN "guest_email" TO "guest_phone";
  END IF;
END $$;

-- 2. Rename the index (guarded: only runs if orders table exists)
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.tables
    WHERE table_schema = 'public' AND table_name = 'orders'
  ) THEN
    DROP INDEX IF EXISTS "idx_orders_guest_email";
    CREATE INDEX IF NOT EXISTS "idx_orders_guest_phone"
      ON "orders" ("guest_phone");
  END IF;
END $$;
