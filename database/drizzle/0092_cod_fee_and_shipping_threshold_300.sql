-- Delivery and COD charge policy (approved 2026-10-18).
--
-- 1. orders.cod_fee — the cash-on-delivery handling fee actually charged,
--    included in total_amount. Snapshotted on the order so a later change to
--    the fee never rewrites historical orders. Existing orders (all placed
--    before any COD fee existed) correctly default to 0.
--    run-migrate.cjs ensureCriticalSchema also adds this column idempotently:
--    Drizzle lists every mapped column in every INSERT, so if this migration
--    were ever skipped, order creation would fail outright.
--
-- 2. free_shipping_threshold 200 → 300. Only an untouched value of 200 is
--    moved, so a threshold an admin has deliberately set to something else is
--    left alone.

ALTER TABLE orders ADD COLUMN IF NOT EXISTS cod_fee numeric(12, 2) DEFAULT '0' NOT NULL;

UPDATE settings SET value = '300' WHERE key = 'free_shipping_threshold' AND value = '200';

INSERT INTO settings (key, value, type, is_public)
VALUES ('free_shipping_threshold', '300', 'number', true)
ON CONFLICT (key) DO NOTHING;
