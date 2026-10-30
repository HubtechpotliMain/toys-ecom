-- Multi-courier shipping (Amazon Shipping India + provider-independent core).
--
-- Additive only: nine new tables, no changes to existing tables. The legacy
-- shiprocket_orders flow and all its data are untouched, and because no column
-- is added to an existing table a skipped migration cannot break INSERTs on
-- orders or shiprocket_orders. Everything is IF NOT EXISTS so it is re-runnable.

CREATE TABLE IF NOT EXISTS courier_provider_settings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider varchar(40) NOT NULL UNIQUE,
  enabled boolean NOT NULL DEFAULT false,
  volumetric_divisor integer,
  weight_slab_grams integer,
  weight_rounding varchar(20),
  last_verified_at timestamptz,
  last_success_at timestamptz,
  last_error_at timestamptz,
  last_error text,
  verified_environment varchar(20),
  settings jsonb NOT NULL DEFAULT '{}'::jsonb,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS courier_package_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(80) NOT NULL,
  package_type varchar(20) NOT NULL DEFAULT 'BOX',
  material varchar(80),
  length_cm numeric(8,2) NOT NULL,
  width_cm numeric(8,2) NOT NULL,
  height_cm numeric(8,2) NOT NULL,
  tare_grams integer NOT NULL DEFAULT 0,
  active boolean NOT NULL DEFAULT true,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_courier_package_templates_name ON courier_package_templates (lower(name));

CREATE TABLE IF NOT EXISTS order_shipment_packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE REFERENCES orders(id) ON DELETE CASCADE,
  packages jsonb NOT NULL,
  package_hash varchar(64) NOT NULL,
  catalogue_estimate jsonb,
  revision integer NOT NULL DEFAULT 1,
  updated_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS order_shipment_package_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  revision integer NOT NULL,
  before jsonb,
  after jsonb NOT NULL,
  reason varchar(300),
  acknowledged_warnings jsonb NOT NULL DEFAULT '[]'::jsonb,
  changed_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_pkg_revisions_order ON order_shipment_package_revisions (order_id, revision);

CREATE TABLE IF NOT EXISTS courier_quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  provider varchar(40) NOT NULL,
  courier_id varchar(100) NOT NULL,
  courier_name varchar(150) NOT NULL,
  service_id varchar(100),
  service_name varchar(150),
  provider_request_ref text,
  provider_rate_ref varchar(200),
  total_charge numeric(12,2) NOT NULL,
  cod_amount numeric(12,2) NOT NULL DEFAULT 0,
  package_hash varchar(64) NOT NULL,
  destination_pincode varchar(10),
  destination_state varchar(100),
  rate jsonb NOT NULL,
  raw_rate jsonb,
  expires_at timestamptz,
  booked_at timestamptz,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_courier_quotes_order ON courier_quotes (order_id, created_at);
CREATE INDEX IF NOT EXISTS idx_courier_quotes_provider ON courier_quotes (provider);

CREATE TABLE IF NOT EXISTS courier_shipments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id),
  provider varchar(40) NOT NULL,
  quote_id uuid REFERENCES courier_quotes(id),
  idempotency_key varchar(200) NOT NULL UNIQUE,
  status varchar(30) NOT NULL DEFAULT 'BOOKING',
  provider_shipment_id varchar(200),
  tracking_id varchar(100),
  carrier_id varchar(100),
  carrier_name varchar(150),
  service_name varchar(150),
  package_snapshot jsonb NOT NULL,
  chargeable_snapshot jsonb,
  payment_mode varchar(10) NOT NULL,
  destination_pincode varchar(10),
  destination_state varchar(100),
  cod_amount numeric(12,2) NOT NULL DEFAULT 0,
  quoted_total numeric(12,2),
  confirmed_total numeric(12,2),
  invoiced_total numeric(12,2),
  invoiced_note text,
  invoiced_at timestamptz,
  courier_billed_grams integer,
  uncertain_reason text,
  cancel_reason text,
  cancelled_at timestamptz,
  delivered_at timestamptz,
  last_tracked_at timestamptz,
  tracking_sync_error text,
  booked_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
-- One live booking per order; cancelled / failed bookings release the slot.
CREATE UNIQUE INDEX IF NOT EXISTS uq_courier_shipments_active_order
  ON courier_shipments (order_id) WHERE status NOT IN ('CANCELLED', 'FAILED');
CREATE INDEX IF NOT EXISTS idx_courier_shipments_tracking ON courier_shipments (tracking_id);
CREATE INDEX IF NOT EXISTS idx_courier_shipments_status ON courier_shipments (status);
CREATE INDEX IF NOT EXISTS idx_courier_shipments_provider ON courier_shipments (provider, created_at);

CREATE TABLE IF NOT EXISTS courier_booking_attempts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id uuid NOT NULL REFERENCES courier_shipments(id) ON DELETE CASCADE,
  outcome varchar(20) NOT NULL,
  http_status integer,
  error_code varchar(100),
  message text,
  duration_ms integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_courier_attempts_shipment ON courier_booking_attempts (shipment_id);

CREATE TABLE IF NOT EXISTS courier_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id uuid NOT NULL REFERENCES courier_shipments(id) ON DELETE CASCADE,
  type varchar(20) NOT NULL,
  format varchar(10) NOT NULL,
  r2_key text NOT NULL,
  sha256 varchar(64) NOT NULL,
  size_bytes integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_courier_documents_shipment_type_format ON courier_documents (shipment_id, type, format);

CREATE TABLE IF NOT EXISTS courier_tracking_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id uuid NOT NULL REFERENCES courier_shipments(id) ON DELETE CASCADE,
  provider_code varchar(100) NOT NULL,
  normalized_status varchar(30),
  description text,
  location varchar(255),
  occurred_at timestamptz NOT NULL,
  dedupe_key varchar(64) NOT NULL,
  raw_payload jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS uq_courier_tracking_dedupe ON courier_tracking_events (shipment_id, dedupe_key);
CREATE INDEX IF NOT EXISTS idx_courier_tracking_shipment_time ON courier_tracking_events (shipment_id, occurred_at);
