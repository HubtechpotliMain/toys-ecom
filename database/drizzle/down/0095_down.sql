-- Reverses the reversible parts of 0095. Run by hand only if they must be undone.
--
-- Not reverted, deliberately:
--   * policy text naming Matosia Infotech (reverting would republish the retired
--     seller entity; edit policies in the admin CMS instead);
--   * the stated delivery charges and the refund-policy contact line (edit in CMS);
--   * trimmed brand slugs (a slug with a trailing space was the defect).
UPDATE settings SET value = 'care@khilonaJunction.in'
WHERE key = 'support_email' AND value = 'care@khilonajunction.com';

DELETE FROM redirects
WHERE from_path = '/categories/barbie-dolls' AND to_path = '/categories/fashion-dolls';

UPDATE categories SET name = 'Barbie Dolls', slug = 'barbie-dolls', updated_at = NOW()
WHERE slug = 'fashion-dolls' AND deleted_at IS NULL
  AND NOT EXISTS (SELECT 1 FROM categories WHERE slug = 'barbie-dolls' AND deleted_at IS NULL);
