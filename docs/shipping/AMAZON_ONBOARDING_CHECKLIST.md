# Amazon Shipping — onboarding checklist

Work through in order. Tick only what is actually done; the app will not enable Amazon until step 6 succeeds.

## Amazon side (manual, cannot be done from code)

- [ ] 1. Open / activate an Amazon Shipping India account and complete business KYC, bank and rate-card activation (https://shipping.amazon.in/get-started).
- [ ] 2. Ask your Amazon account manager to enable **API access** and the **Direct-to-Consumer Shipping** role for the account, and to confirm India API hosts (see research doc, "Items needing Amazon confirmation").
- [ ] 3. Register a developer profile / application in the Solution Provider Portal; note the LWA **client id** and **client secret**.
- [ ] 4. An **admin** of the Amazon shipper account authorises the app → copy the **refresh token**.
- [ ] 5. Register the pickup address/warehouse with Amazon and confirm pickup is arranged from bookings (the v2 API has no pickup-scheduling call).

## Our side

- [ ] 6. Add `AMAZON_SHIPPING_CLIENT_ID`, `_CLIENT_SECRET`, `_REFRESH_TOKEN` to the API service. Keep `AMAZON_SHIPPING_ENV=sandbox`. Redeploy.
- [ ] 7. Apply migration `0093_multi_courier_shipping` to the database (`pnpm db:migrate`). **Check the migration ledger first** — see the project note on the Drizzle journal `when` ordering.
- [ ] 8. Shipping → Providers → Amazon → enter a probe PIN/city/state → **Test connection**. It must say the rates call succeeded.
- [ ] 9. Switch the provider **On**. Do a sandbox end-to-end on a test order: package → compare → book → label → cancel.
- [ ] 10. Confirm COD with a sandbox COD order; check the COD value-added-service id appears and no warning is shown on the rate.
- [ ] 11. Enter Amazon's real divisor/slab from your rate card in Providers → Weight rules.
- [ ] 12. Switch `AMAZON_SHIPPING_ENV=production`, redeploy, **Test connection** again (verification resets on an environment change), then enable.
- [ ] 13. First live booking: a real, low-value, prepaid order. Verify the label scans, pickup happens, tracking moves.
