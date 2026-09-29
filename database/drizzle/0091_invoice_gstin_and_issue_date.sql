-- Invoice identity corrections.
--
-- 1. GSTIN. The invoice path reads settings.gstin, which still held the old
--    registration 07EPFK1839K1ZL. Every tax invoice issued under it carries a
--    GSTIN that does not belong to the seller. Correct it in place so the
--    setting stays the single source of truth for the PDF, the storefront
--    footer and the contact pages.
--
-- 2. invoices.issued_at. Invoice date was read from orders.created_at at render
--    time. That is the right business event, but it was never captured on the
--    invoice row, so nothing pinned the issue date if an order record were ever
--    corrected. Backfilled from the order so existing invoices keep the date
--    they were actually issued with.

INSERT INTO settings (key, value, type, is_public)
VALUES ('gstin', '07AAMCT2923C1Z9', 'string', true)
ON CONFLICT (key) DO UPDATE
  SET value = EXCLUDED.value,
      type = EXCLUDED.type,
      is_public = EXCLUDED.is_public;

-- Seller identity used on the tax invoice. Seeded only when absent so a
-- deployment that has already customised them is not overwritten.
INSERT INTO settings (key, value, type, is_public) VALUES
  ('company_legal_name', 'TECHPOTLI E-COMMERCE PRIVATE LIMITED', 'string', true),
  ('company_address', 'C-52A, LGF, Kalkaji, New Delhi 110019', 'string', true),
  ('company_state', 'Delhi', 'string', true),
  ('company_state_code', '07', 'string', true),
  ('support_email', 'care@khilonaJunction.in', 'string', true),
  ('support_phone', '+91 94303 96688', 'string', true),
  ('company_website', 'www.khilonajunction.com', 'string', true)
ON CONFLICT (key) DO NOTHING;

ALTER TABLE invoices ADD COLUMN IF NOT EXISTS issued_at timestamptz;

UPDATE invoices i
SET issued_at = o.created_at
FROM orders o
WHERE i.order_id = o.id
  AND i.issued_at IS NULL;
