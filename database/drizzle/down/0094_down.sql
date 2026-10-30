-- Reverses 0094. Drops only the snapshot columns; invoices, credit notes and stored PDFs are untouched.
ALTER TABLE credit_notes DROP COLUMN IF EXISTS seller_snapshot;
ALTER TABLE invoices DROP COLUMN IF EXISTS seller_snapshot;
