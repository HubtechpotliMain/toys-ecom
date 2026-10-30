-- Reverses 0093. Drops only the new multi-courier tables; legacy shipping data is untouched.
DROP TABLE IF EXISTS courier_tracking_events;
DROP TABLE IF EXISTS courier_documents;
DROP TABLE IF EXISTS courier_booking_attempts;
DROP TABLE IF EXISTS courier_shipments;
DROP TABLE IF EXISTS courier_quotes;
DROP TABLE IF EXISTS order_shipment_package_revisions;
DROP TABLE IF EXISTS order_shipment_packages;
DROP TABLE IF EXISTS courier_package_templates;
DROP TABLE IF EXISTS courier_provider_settings;
