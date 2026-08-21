-- 0067_order_number_sequence
-- Replaces the race-prone "SELECT count(*) + 1" order-number generation with a real
-- Postgres sequence. nextval() is atomic across concurrent transactions/connections,
-- so two simultaneous checkouts can no longer be assigned the same order number.

CREATE SEQUENCE IF NOT EXISTS order_number_seq;

-- Seed the sequence to continue after any orders that already exist, so newly generated
-- numbers cannot collide with historical order numbers minted by the old count-based logic.
SELECT setval('order_number_seq', GREATEST((SELECT count(*) FROM orders), 0) + 1, false);
