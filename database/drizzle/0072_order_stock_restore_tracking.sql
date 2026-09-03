-- Inventory correctness: make "return this order's stock" idempotent and
-- durable across both of its states.
--
-- Before this migration, cancelling a *confirmed* order silently lost stock.
-- confirmPaidOrder -> commitForOrder consumes the reservation rows with a
-- DELETE ... RETURNING, converting them into a `sale` movement. A later cancel
-- called releaseForOrder, which claims the same (already-deleted) rows, got an
-- empty list, and returned nothing to available stock. Every refunded confirmed
-- order permanently reduced sellable inventory.
--
-- The reservation path is already idempotent (the DELETE ... RETURNING is the
-- claim). The committed path had no equivalent claim, so add one: two
-- timestamps on orders that let a single atomic UPDATE decide who restocks.
--
-- Additive and idempotent. Older application builds ignore both columns.

ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "stock_committed_at" timestamptz;
ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "stock_restored_at" timestamptz;

COMMENT ON COLUMN "orders"."stock_committed_at" IS
  'Set when reserved stock was converted to a sale (InventoryLockService.commitForOrder). Non-null means the units left available stock and a cancellation must restock them.';
COMMENT ON COLUMN "orders"."stock_restored_at" IS
  'Claim marker. Set by a single conditional UPDATE so that concurrent or repeated cancellations restock exactly once.';

-- Supports the restore claim: WHERE id = $1 AND stock_committed_at IS NOT NULL
--                                AND stock_restored_at IS NULL
CREATE INDEX IF NOT EXISTS "idx_orders_stock_restore_pending"
  ON "orders" ("id")
  WHERE "stock_committed_at" IS NOT NULL AND "stock_restored_at" IS NULL;

-- Backfill: orders already confirmed before this migration had their stock
-- committed, but we cannot know whether a cancellation already (incorrectly)
-- failed to restock them. Mark only currently-live confirmed orders as
-- committed, so future cancellations of them restock correctly. Orders already
-- in a terminal cancelled/refunded state are left with both columns NULL —
-- restocking them now would credit inventory that was never returned.
UPDATE "orders"
   SET "stock_committed_at" = COALESCE("updated_at", "created_at")
 WHERE "stock_committed_at" IS NULL
   AND "payment_status" = 'captured'
   AND "status" NOT IN ('cancelled', 'refunded', 'partially_refunded', 'pending', 'payment_failed');
