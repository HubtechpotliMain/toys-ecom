# Multi-courier shipping — implementation report

Date: 2026-10-30. Status: **implemented and tested with mocks; Amazon is not live** (no credentials, no sandbox run — see Blockers).

## 1. Initial audit findings
See `SHIPPING_ARCHITECTURE.md` → "Audit summary". Corrections to the brief: the repo uses **Drizzle**, not Prisma; shipping was
already substantially built (Shiprocket client/service/webhook, package resolver, duplicate-create claim), so this work extends it.

## 2. Architecture decisions
Additive tables only; provider interface with declared capabilities; quote bound to package hash; no auto-booking; four distinct prices;
credentials only in env; provider cannot be enabled until a real API call succeeds; uncertain-outcome state instead of retry. Details in `SHIPPING_ARCHITECTURE.md`.

## 3. Files created
API `apps/api/src/modules/shipping/courier/`: `package-engine.ts`, `package-hash.ts`, `provider.types.ts`, `courier-status.ts`, `rate-comparison.ts`,
`circuit-breaker.ts`, `courier-analytics.ts`, `label-merge.ts`, `courier.repository.ts`, `courier-settings.service.ts`, `courier-provider.registry.ts`,
`courier-package.service.ts`, `courier-rate.service.ts`, `courier-booking.service.ts`, `courier-document.service.ts`, `courier-tracking.service.ts`,
`courier-reporting.service.ts`, `courier.controller.ts`, `shiprocket.provider.ts`, `amazon/{amazon-shipping.client,amazon-mapper,amazon-shipping.provider}.ts`.
Database: `database/src/schema/courier.ts`, `database/drizzle/0093_multi_courier_shipping.sql`, `database/drizzle/down/0093_down.sql`.
Admin: `lib/api/courier.ts`, `components/orders/courier/{package-math.ts,package-math.test.ts,PackageEditor,RateComparison,ShipmentCard,CourierShippingPanel}.tsx`, `app/(dashboard)/shipping/page.tsx`.
Tests: `apps/api/test/{courier-core,amazon-mapper,courier-booking,courier-package,courier-ops}.spec.ts`. Docs: `docs/shipping/*`.

## 4. Files modified
`shipment-package.ts` (+`ADMIN_PACKAGE` top precedence, fully backward compatible), `shipping.service.ts` (admin package in resolver; refuse create when another courier holds a booking; refuse multi-package),
`shipping.repository.ts` (+3 read helpers), `shipping.module.ts`, `config/env.schema.ts`, `config/config.service.ts` (Amazon vars),
`database/src/schema/index.ts`, `database/drizzle/meta/_journal.json` (entry 0093, `when` monotonic), `apps/admin/lib/navigation.ts`, `apps/admin/app/(dashboard)/orders/[id]/page.tsx` (mount panel), `apps/api/package.json` + lockfile (`pdf-lib@1.17.1`).

## 5. Migration
`0093_multi_courier_shipping` — nine new tables, all `IF NOT EXISTS`; down script included. **Not applied to any database.** Apply with `pnpm db:migrate` after checking the migration ledger (known journal-`when` hazard in this repo).

## 6. API endpoints (`/admin/courier`, permission `shipping:write`)
`GET providers` · `POST providers/:key/test` · `PATCH providers/:key/enabled|policy` · `GET|PUT orders/:id/package` · `GET|POST package-templates` · `PATCH package-templates/:id/active` ·
`POST orders/:id/rates` · `POST orders/:id/book` · `GET orders/:id/shipping` · `GET shipments` · `GET shipments/uncertain` · `POST shipments/:id/cancel|resolve|sync` ·
`GET shipments/:id/label` (binary) · `POST labels/bulk` (merged PDF) · `PATCH shipments/:id/invoice` · `POST tracking/sync-all` · `GET analytics` · `GET reconciliation`.

## 7. Amazon integration
Direct Shipping API v2 per `AMAZON_SHIPPING_API_RESEARCH.md`: LWA token (Redis-cached), getRates (EXTERNAL channel, COD VAS), purchaseShipment (label in response, stored as received),
getTracking (polled), cancelShipment, getShipmentDocuments (recovery). Not implemented: oneClickShipment (deliberate), NDR feedback, claims, push notifications, additional-inputs.

## 8. Shiprocket changes
No behaviour change to existing endpoints. Adds a rates adapter (with dimensions + declared value + COD), live-tracking read, mirror row on unified bookings,
and the cross-courier / multi-package guards in `createShipment`. **Not added:** Shiprocket cancel/amend (no such call existed; bookings stay locked as before).

## 9. Admin panel
Order page → "Shipping" card (package editor, rate comparison, booking confirmation, label preview/print/download, tracking, cancel, uncertain-booking resolution).
New "Shipping hub" page (Shipments + bulk print, Providers + test/enable/weight rules + box presets, Analytics, Reconciliation). The legacy Shiprocket stepper and package card are left in place.

## 10. Test results
- API: **118 files / 1268 tests passed**, 12 skipped (pre-existing). New: 5 spec files, 109 tests.
- Admin: new `package-math.test.ts` 12/12. Full admin run has 6 files failing with "No test suite found" and 1 timing-flaky blog test — all reproduce on a clean baseline / pass in isolation (not caused by this work).
- Typecheck: API, database, admin clean. Lint: all new/changed API code clean; admin changed paths clean.
- Not run: real HTTP to Amazon/Shiprocket, Postgres migration, browser E2E (see Testing guide).

## 11. Build results
API `nest build` ✔ (DI metadata of all 13 new injectables checked on the compiled output). Admin `next build` ✔ (exit 0; only pre-existing lint warnings in unrelated files).

## 12. Security review
Credentials env-only, never logged/returned; LWA token cached per environment; all calls server-side; RBAC `shipping:write`; DTO validation with whitelist; prices taken from stored quotes, not the client;
cancel needs a reason + status guard + CAS claim; idempotency key + partial unique index; purchase never retried; audit via order timeline + revisions + attempts; labels private in R2 with SHA-256 check, streamed through the authenticated API (no public URL);
bulk endpoints capped at 50. Gaps: no separate `shipping:cancel` permission (would need a seed migration); global throttler only (no per-route limit); no webhook for Amazon (polling).

## 13. Performance
5–20 orders/day: provider calls concurrent with 30 s deadline each; one Redis lock per 30-min sync; ≤40 polls/cycle at 300 ms spacing (≪ 5 TPS); quotes pruned after 30 days; circuit breaker per process.

## 14. Remaining blockers
1. Amazon account approval, API role, credentials, India API host (unverified), COD terms, divisor/slabs.
2. Migration 0093 not yet applied anywhere.
3. No sandbox run — Amazon behaviour (rate item ids, COD id, event codes) is from documentation only.
4. Shiprocket cancel not implemented.
5. Multi-package parcels cannot be quoted (both couriers: one package per shipment).

## 15–17. Adding credentials, activating production, onboarding
`ENVIRONMENT_VARIABLES.md` and `AMAZON_ONBOARDING_CHECKLIST.md`. In short: set the three `AMAZON_SHIPPING_*` secrets (sandbox) → apply migration → Providers → Test connection with a probe PIN → enable → sandbox end-to-end → switch to production → re-test → enable.
