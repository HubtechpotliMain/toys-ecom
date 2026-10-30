-- Seller identity snapshots on tax documents.
--
-- Until now an invoice stored only a GSTIN; the supplier's name and address were
-- read from the live settings every time a PDF was rendered. When the business
-- identity changes (TECHPOTLI E-COMMERCE PRIVATE LIMITED -> Matosia Infotech) that
-- would silently re-label every invoice that is re-rendered, and a credit note
-- raised against an old invoice would carry the new supplier.
--
-- This migration is additive and non-destructive:
--   * adds a nullable jsonb column to invoices and credit_notes;
--   * backfills ONLY rows where it is NULL, from the settings in force right now,
--     i.e. the identity those documents were actually issued under. It must
--     therefore run before any change to the company_* / gstin settings;
--   * never touches pdf_url, gstin, totals, billing details or any other column,
--     and never modifies a stored PDF.
-- New documents write their own snapshot at issue time.

ALTER TABLE invoices ADD COLUMN IF NOT EXISTS seller_snapshot jsonb;
ALTER TABLE credit_notes ADD COLUMN IF NOT EXISTS seller_snapshot jsonb;

UPDATE invoices i
SET seller_snapshot = jsonb_build_object(
  'version', 'legacy-pre-matosia',
  'legalName', COALESCE((SELECT value FROM settings WHERE key = 'company_legal_name'), 'TECHPOTLI E-COMMERCE PRIVATE LIMITED'),
  'brandName', 'Khilona Junction',
  'tradeName', 'Khilona Junction',
  'gstin', COALESCE(i.gstin, (SELECT value FROM settings WHERE key = 'gstin')),
  'registeredAddress', COALESCE((SELECT value FROM settings WHERE key = 'company_address'), 'C-52A, LGF, Kalkaji, New Delhi 110019'),
  'stateCode', COALESCE((SELECT value FROM settings WHERE key = 'company_state_code'), '07'),
  'stateName', COALESCE((SELECT value FROM settings WHERE key = 'company_state'), 'Delhi')
)
WHERE i.seller_snapshot IS NULL;

-- A credit note belongs to the supplier of the invoice it corrects.
UPDATE credit_notes c
SET seller_snapshot = i.seller_snapshot
FROM invoices i
WHERE c.invoice_id = i.id
  AND c.seller_snapshot IS NULL
  AND i.seller_snapshot IS NOT NULL;
