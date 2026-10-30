# Amazon Shipping (India) API — Research Notes

Researched 2026-10-30 from Amazon's own developer documentation. Anything not found
in those pages is marked **UNVERIFIED** and is not relied on by the code.

## Official sources

| Topic | URL |
|---|---|
| Product site | https://shipping.amazon.in/ (lists "Seamless API integrations — via aggregators or direct"; links to /integrations and /get-started; no API docs) |
| API v2 reference | https://developer-docs.shipping.amazon.com/apis/docs/shipping-api-v2-reference |
| API v2 model | https://developer-docs.shipping.amazon.com/apis/docs/shipping-api-v2-model |
| Create-shipment workflow | https://developer-docs.shipping.amazon.com/apis/docs/workflow-for-creating-a-shipment |
| Purchase tutorial | https://developer-docs.shipping.amazon.com/apis/docs/tutorial-purchase-a-shipment-from-a-rate |
| Tracking tutorial | https://developer-docs.shipping.amazon.com/apis/docs/tutorial-track-a-shipment |
| FAQ | https://developer-docs.shipping.amazon.com/apis/docs/frequently-asked-questions |
| LWA token | https://developer-docs.shipping.amazon.com/apis/reference/get-access-token |

(`developer-docs.amazon.com/amazon-shipping/...` 301-redirects to the host above.)

## Authentication

- Login with Amazon (LWA) refresh-token grant: `POST https://api.amazon.com/auth/o2/token`,
  form body `grant_type=refresh_token`, `refresh_token`, `client_id`, `client_secret`.
- Access token valid **1 hour**; refresh tokens do not expire. Sent as header `x-amz-access-token`.
- A seller/shipper **admin** must authorise the app to obtain a refresh token. The app needs the
  *Direct-to-Consumer Shipping* or *Amazon Logistics* role.
- No AWS SigV4 signing is described for Shipping v2.
- Business header: `x-amzn-shipping-business-id: AmazonShipping_IN` (enum also has US/UK/IT/ES/FR).
- UNVERIFIED: whether UK/FR/IT/ES-style regional LWA hosts exist for India. The FAQ says other
  regions have their own token host but names none for India. The code defaults to
  `api.amazon.com` and allows an override (`AMAZON_SHIPPING_LWA_URL`).

## Environments / base URLs

- FAQ lists EU: `https://sellingpartnerapi-eu.amazon.com` (sandbox `https://sandbox.sellingpartnerapi-eu.amazon.com`)
  and NA equivalents.
- **UNVERIFIED for India.** No India host is named. India sellers normally sit on Amazon's EU
  SP-API region, so the code defaults to the EU hosts and exposes `AMAZON_SHIPPING_BASE_URL`.
  Confirm with Amazon during onboarding.
- "Sandbox service IDs may differ from production."

## Operations (all `WorldWide` unless noted)

| Operation | Method / path | Used here |
|---|---|---|
| getRates | `POST /shipping/v2/shipments/rates` | yes |
| purchaseShipment | `POST /shipping/v2/shipments` | yes |
| oneClickShipment | `POST /shipping/v2/oneClickShipment` | **no** — would book without a priced, admin-confirmed rate |
| getTracking | `GET /shipping/v2/tracking?trackingId&carrierId` | yes (polled) |
| getShipmentDocuments | `GET /shipping/v2/shipments/{id}/documents?packageClientReferenceId&format&dpi` | yes (label recovery only) |
| cancelShipment | `PUT /shipping/v2/shipments/{id}/cancel` (returns `{}`) | yes |
| submitNdrFeedback | `POST /shipping/v2/ndrFeedback` (**IN only**) | **not yet** |
| createClaim | `POST /shipping/v2/claims` (**IN only**) | **not yet** |
| getAdditionalInputs | `GET .../additionalInputs/schema` | no — rates needing extra inputs are shown but not bookable |
| getAccessPoints | UK only | n/a |

## Flow implemented

1. `getRates` with `channelDetails.channelType = "EXTERNAL"` (Khilona Junction is not an Amazon
   marketplace seller), `shipFrom`, `shipTo`, one `packages[]` entry, optional
   `valueAddedServices.collectOnDelivery.amount` for COD, optional `taxDetails[{taxType:"GST", taxRegistrationNumber}]`.
2. Admin picks a rate. `purchaseShipment` with `requestToken`, `rateId`, `requestedDocumentSpecification`
   (must be one of that rate's `supportedDocumentSpecifications`), `requestedValueAddedServices[{id}]` for COD.
3. Response carries `shipmentId` and `packageDocumentDetails[].{trackingId, packageDocuments[].{type,format,contents(base64)}}`
   — the label comes back in the purchase response itself.

Request/response field names used by the code are exactly those in Amazon's v2 model
(`Address`: name, addressLine1-3, city, stateOrRegion, postalCode, countryCode, phoneNumber, email;
`Package`: dimensions{length,width,height,unit INCH|CENTIMETER}, weight{value,unit GRAM|KILOGRAM|OUNCE|POUND},
insuredValue, items[], packageClientReferenceId; `Currency`: value number, unit ISO-4217).

## Limits and rules

- **One package per shipment** ("Each shipment supports only one package"). The system stores multi-package
  entries but marks both couriers ineligible for them.
- **Purchase must happen within 10 minutes of rate creation** (error `TOKEN_EXPIRED`). Quotes expire at fetch + 10 min.
- Rate limit: 5 TPS shared across getRates/purchase/cancel/getDocuments; tracking has its own 5 TPS. Exceeding → HTTP 429.
- Dimensions are normalised by Amazon (length ≥ width ≥ height).
- Label formats: PDF, PNG, ZPL (203/300 dpi). ZPL needs a Zebra printer. PDF/PNG: omit `dpi`.
- Tracking detail is kept 45 days after creation.
- Documents requested must match a specification returned for the chosen rate.

## Tracking

- Poll `getTracking` (documented). Response: `eventHistory[].{eventCode, eventTime, shipmentType FORWARD|RETURNS, location}`,
  `summary.status`, `summary.trackingDetailCodes`, `promisedDeliveryDate`, `proofOfDelivery`.
- **Push notifications exist** (separate "Push Notifications – Tracking a Shipment" page, subscription steps not read) but
  rely on Amazon's Notifications API destinations (AWS SQS/EventBridge). This deployment has no such destination, so
  polling is used. Revisit if volume grows.
- Event codes confirmed by documentation examples: `ReadyForReceive`, `PickupDone`, `Delivered`, `Undeliverable`,
  `Rejected`, `ReturnInitiated`. **The complete enum is UNVERIFIED**; unmapped codes are stored but never move a shipment.

## COD

- Requested via `valueAddedServices.collectOnDelivery.amount` on getRates; `requestedValueAddedServices[{id}]` on purchase.
- The COD service **id value is not published** — the code reads it from the rate's
  `availableValueAddedServiceGroups` and warns when absent.
- UNVERIFIED: COD charges, settlement timing and remittance cycle (the FAQ does not mention COD).

## Weight

- UNVERIFIED: Amazon publishes no India volumetric divisor / rounding slab in the pages read. The code uses 5000 / 0.5 kg
  **flagged as assumed**, configurable in Shipping → Providers, and always displays the rate's own `billedWeight`.

## Items needing Amazon confirmation

1. India API host (sandbox + production) and LWA host.
2. Exact COD value-added-service id and COD fee / remittance terms.
3. Volumetric divisor, weight slabs, max weight/dimensions for `SWA-IN-*` services.
4. Whether `rateItemList` ids include GST and how GST is shown (total is treated as authoritative; GST never added on top).
5. Full tracking `eventCode` enum and NDR workflow (`submitNdrFeedback` payload).
6. Whether a booking can be looked up by `packageClientReferenceId` after a timeout (no such operation is documented).
7. Cancellation window / fee after pickup is scheduled.
8. Sandbox behaviour for COD and cancellation.

India service ids seen in the FAQ: `SWA-IN-OA` (Standard), `SWA-IN-EXPD` (Express Ground Forward),
`SWA-IN-EXPD-RTO`, `SWA-IN-EXPD-AIR`, `SWA-IN-EXPD-AIR-RTO`; carrier id `ATS`.
