-- Seller settings rows and the customer-care number (October 2026).
--
-- 1. The settings rows gstin and company_legal_name still held the retired
--    TECHPOTLI values written by 0091. Invoices and /settings/public already
--    take the seller from code (packages/types/src/business-identity.ts), but
--    the admin Settings page lists the raw rows, so it still showed the old
--    name and GSTIN. The only reader that needed the old values is 0094's
--    snapshot backfill, which runs before this file on every database.
--
-- 2. One customer-care number, +91 99114 75599, wherever the site states one.
--    settings.support_phone is printed on every new invoice, and the policies,
--    one FAQ and one CMS page carried three different retired numbers. The
--    footer (CMS site chrome) already shows the new number and is left alone.
--
-- Every change is guarded by the exact old value, so re-running the file
-- changes nothing and a value an admin has since edited is left alone. Stored
-- invoice PDFs and seller snapshots are not touched. Each block logs a WARNING
-- instead of raising, so a content fix can never stop the API booting.

DO $$
BEGIN
  UPDATE settings
  SET value = '07EPFPK1839K1ZL', updated_at = NOW()
  WHERE key = 'gstin'
    AND upper(btrim(value)) IN ('07AAMCT2923C1Z9', '07EPFK1839K1ZL', '29AAAAA0000A1Z5');

  UPDATE settings
  SET value = 'Matosia Infotech', updated_at = NOW()
  WHERE key = 'company_legal_name'
    AND value ILIKE '%techpotli%';

  UPDATE settings
  SET value = '+91 99114 75599', updated_at = NOW()
  WHERE key = 'support_phone'
    AND value = '+91 94303 96688';
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING '0097 seller settings skipped: %', SQLERRM;
END $$;
--> statement-breakpoint

DO $$
BEGIN
  UPDATE policies
  SET content = regexp_replace(content, '\+91 (94303 96688|9211405666|9810659666)', '+91 99114 75599', 'g'),
      version = version + 1,
      updated_at = NOW()
  WHERE deleted_at IS NULL
    AND content ~ '\+91 (94303 96688|9211405666|9810659666)';

  -- The Cancellation Policy listed only the landline. Keep it beside the new
  -- number, as the footer does.
  UPDATE policies
  SET content = REPLACE(
        content,
        '<strong>Customer Care:</strong> 011-47200987',
        '<strong>Customer Care:</strong> +91 99114 75599, 011-47200987'
      ),
      version = version + 1,
      updated_at = NOW()
  WHERE slug = 'cancellation-policy'
    AND deleted_at IS NULL
    AND content LIKE '%<strong>Customer Care:</strong> 011-47200987%';
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING '0097 policy phone skipped: %', SQLERRM;
END $$;
--> statement-breakpoint

DO $$
BEGIN
  UPDATE faqs
  SET answer = regexp_replace(answer, '\+91 (94303 96688|9211405666|9810659666)', '+91 99114 75599', 'g'),
      updated_at = NOW()
  WHERE deleted_at IS NULL
    AND answer ~ '\+91 (94303 96688|9211405666|9810659666)';
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING '0097 FAQ phone skipped: %', SQLERRM;
END $$;
--> statement-breakpoint

-- CMS pages: both the draft and the published snapshot, so a later publish
-- cannot bring the old number back.
DO $$
BEGIN
  UPDATE pages
  SET content = regexp_replace(content, '\+91 (94303 96688|9211405666|9810659666)', '+91 99114 75599', 'g'),
      published_content = regexp_replace(published_content, '\+91 (94303 96688|9211405666|9810659666)', '+91 99114 75599', 'g'),
      blocks = regexp_replace(blocks::text, '\+91 (94303 96688|9211405666|9810659666)', '+91 99114 75599', 'g')::jsonb,
      published_blocks = regexp_replace(published_blocks::text, '\+91 (94303 96688|9211405666|9810659666)', '+91 99114 75599', 'g')::jsonb,
      version = version + 1,
      updated_at = NOW()
  WHERE deleted_at IS NULL
    AND (
      content ~ '\+91 (94303 96688|9211405666|9810659666)'
      OR published_content ~ '\+91 (94303 96688|9211405666|9810659666)'
      OR blocks::text ~ '\+91 (94303 96688|9211405666|9810659666)'
      OR published_blocks::text ~ '\+91 (94303 96688|9211405666|9810659666)'
    );
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING '0097 CMS page phone skipped: %', SQLERRM;
END $$;
