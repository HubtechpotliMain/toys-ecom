# Multi-courier shipping — architecture

## Audit summary (what existed)

- Repo is **Drizzle/Postgres** (not Prisma): schema in `database/src/schema`, migrations in `database/drizzle` (package `@repo/database`).
- Shiprocket was already integrated: `apps/api/src/modules/shipping/` — `ShiprocketClient` (token cache, retries, error taxonomy),
  `ShippingService` (create order → assign AWB → pickup → label → webhook), `shiprocket_orders` table, guarded duplicate-create claim,
  package resolver (`shipment-package.ts`), estimator and a 5000-divisor chargeable-weight helper.
- Admin: order page with a Shiprocket stepper and a package card that edits only the *packing job* and locks after booking.
- Gaps: single provider; no rate comparison; no label archive (Shiprocket-hosted URL only); no cancel; one hard-coded divisor;
  weight edits impossible once booked; no cost reconciliation.

## Design

```
Admin UI ──► CourierController (/admin/courier/*, shipping:write)
              ├─ CourierPackageService   package entry, validation, revisions, presets
              ├─ CourierRateService      fan-out to providers, persist quotes, eligibility, sort, savings
              ├─ CourierBookingService   idempotent booking, uncertain-outcome handling, cancel, unified read model
              ├─ CourierDocumentService  originals → R2, reprint, re-fetch, bulk merge
              ├─ CourierTrackingService  poll Amazon, insert-only events, forward-only status
              └─ CourierReportingService analytics, reconciliation, invoice entry
                          │
              CourierProviderRegistry ──► ShippingProvider (interface + capabilities)
                          ├─ ShiprocketProvider   rates + live track; booking delegates to the unchanged ShippingService
                          └─ AmazonShippingProvider ─► AmazonShippingClient (LWA, timeout, retry, circuit breaker)
```

Pure, I/O-free modules (all unit-tested): `package-engine` (units, validation, warnings, chargeable weight),
`rate-comparison`, `courier-status`, `amazon-mapper`, `courier-analytics`, `package-hash`, `label-merge`.

### Key decisions

1. **Additive only.** Nine new tables, no column added to an existing table → a skipped migration cannot break order/shipment INSERTs.
   Shiprocket data and flows are untouched; Shiprocket bookings made here are *mirrored* into `courier_shipments` for unified reporting
   while the legacy table stays authoritative for its status/label.
2. **Capabilities, not assumptions.** Each provider declares cod/prepaid/cancel/tracking/maxPackages/quoteTtl. Amazon: 1 package, 10-min quotes,
   cancel yes, pickup-scheduling no. Shiprocket: cancel no (no API call in this codebase).
3. **Quote ↔ package binding.** A quote stores `package_hash`; editing the package invalidates every earlier quote. Booking takes only a quote id and
   the price the admin saw; the stored price is authoritative and a mismatch aborts.
4. **No auto-booking.** Cheapest is a badge. Booking requires a confirmation dialog restating price, parcel, billed weight and COD amount.
5. **Four prices never conflated:** quoted → confirmed-at-booking → invoiced (and "estimated savings" are quote-vs-quote, labelled estimates).
6. **Credentials in the environment only**; DB holds non-secret settings (enabled, weight policy, health). A provider cannot be enabled until a real API call succeeded; `verified` is bound to the environment it was verified in.

### Booking safety (Amazon)

1. Validate order status, payment settled, quote ownership/expiry/package-hash/price/COD amount.
2. Claim the slot: insert `courier_shipments` with `idempotency_key = orderId:quoteId`; partial unique index allows one live booking per order.
   Double-click or two admins → exactly one reaches Amazon (tested).
3. `purchaseShipment` with **0 retries**. A timeout / 5xx / unreadable 2xx → `BOOKING_UNCERTAIN`: the slot stays held, no rebook is possible,
   an admin checks Amazon and either *attaches* the ids or *releases* the slot (reason required).
4. A definite rejection → `FAILED`, slot freed. `TOKEN_EXPIRED` → "quote expired".
5. Success: label bytes stored untouched in R2 (SHA-256 verified on read), shipment `LABEL_GENERATED`, order → `ready_to_ship`.
   R2 failure never loses the booking: the label is re-fetched from Amazon on demand.
6. Cross-courier guard: legacy `createShipment` refuses when another courier holds a live booking.

### Package-mistake protection

Unit toggles preserve physical size; live per-courier volumetric preview; hard limits; sanity warnings (kg/g mix-ups, inches-as-cm,
far-from-catalogue weight, oversized box) that must be explicitly acknowledged (recorded on the revision); a reason is mandatory for
corrections; append-only revision log with before/after; **Amazon bookings can be cancelled and re-booked** after correcting the package.
Shiprocket bookings stay locked (no cancel API implemented) — cancel in their dashboard, the order picks it up.

### Tracking

Amazon is polled every 30 min (batch of 40, 300 ms spacing, single-instance Redis lock). Events are insert-only and deduplicated by
`sha256(shipment|code|time|location)`; status moves forward only (`canAdvanceStatus`), RTO leg is sticky, DELIVERED/RTO_DELIVERED/CANCELLED terminal.
Unmapped codes are stored without changing status. Shiprocket continues to use its authenticated webhook.

### Data model

`courier_provider_settings`, `courier_package_templates`, `order_shipment_packages` (+ `_revisions`), `courier_quotes`,
`courier_shipments`, `courier_booking_attempts`, `courier_documents`, `courier_tracking_events`.
Migration `0093_multi_courier_shipping.sql` with `down/0093_down.sql`.
