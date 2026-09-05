-- Reverse of 0078. The duplicate soft-deletes are data, not schema; restoring
-- them would re-create the duplicated ticker, so only the index is dropped.
DROP INDEX IF EXISTS "uq_announcement_items_live_message";
