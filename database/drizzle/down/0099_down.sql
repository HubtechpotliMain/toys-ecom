-- Reverses 0099_manual_courier_shipments.
-- Never run in production without the owner: it deletes every manual booking's
-- details, holds, idempotency records and queued shipment notifications.
-- Run only after the API is on a build that does not read these tables (any
-- build before 0099 is fine: the migration added no columns to old tables).
-- Manual courier_shipments rows (provider = 'manual') and their tracking
-- events are left in place; they are ordinary courier_shipments rows.
DELETE FROM "admin_role_permissions" WHERE "permission_id" IN (
  SELECT "id" FROM "admin_permissions" WHERE "name" IN ('orders:manual_ship', 'orders:shipment_correct', 'orders:cod_verify')
);
DELETE FROM "admin_permissions" WHERE "name" IN ('orders:manual_ship', 'orders:shipment_correct', 'orders:cod_verify');
DROP INDEX IF EXISTS "uq_courier_shipments_manual_live_awb";
DROP INDEX IF EXISTS "idx_courier_shipments_provider_status_tracked";
DROP TABLE IF EXISTS "shipment_notification_outbox";
DROP TABLE IF EXISTS "idempotency_keys";
DROP TABLE IF EXISTS "order_holds";
DROP TABLE IF EXISTS "manual_shipment_details";
