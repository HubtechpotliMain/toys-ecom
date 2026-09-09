-- Production checkout policy: shipping eligibility is based on pre-coupon
-- merchandise value, with ₹49 below ₹200 and free shipping at ₹200 or above.
INSERT INTO "settings" ("key", "value", "type", "is_public")
VALUES
  ('free_shipping_threshold', '200', 'number', true),
  ('delivery_sla_days', '5', 'number', false)
ON CONFLICT ("key") DO UPDATE
SET "value" = EXCLUDED."value", "type" = EXCLUDED."type", "is_public" = EXCLUDED."is_public", "updated_at" = now();
