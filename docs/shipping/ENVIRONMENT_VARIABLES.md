# Shipping environment variables

All Amazon variables are optional. With none set the app runs exactly as before on Shiprocket,
and the Amazon provider reports "Missing environment variables" in Shipping → Providers.

Set on the **API service** (Railway). Never on Vercel / the browser. Secrets are never stored in the
database and never returned by any endpoint.

| Variable | Required for Amazon | Notes |
|---|---|---|
| `AMAZON_SHIPPING_CLIENT_ID` | yes | LWA client id of your registered Amazon app |
| `AMAZON_SHIPPING_CLIENT_SECRET` | yes | LWA client secret |
| `AMAZON_SHIPPING_REFRESH_TOKEN` | yes | Obtained when an Amazon admin authorises the app |
| `AMAZON_SHIPPING_ENV` | no | `sandbox` (default) or `production`. Defaults to sandbox so production is never reached by omission. Switching it invalidates the "verified" status until you re-test. |
| `AMAZON_SHIPPING_BASE_URL` | no | Override if Amazon gives your account a different host. Default is the EU SP-API host — **unverified for India**. |
| `AMAZON_SHIPPING_LWA_URL` | no | Default `https://api.amazon.com/auth/o2/token` |
| `AMAZON_SHIPPING_BUSINESS_ID` | no | Default `AmazonShipping_IN` |

Existing Shiprocket variables are unchanged: `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD`,
`SHIPROCKET_WEBHOOK_SECRET`, `SHIPROCKET_PICKUP_LOCATION`, `SHIPROCKET_PICKUP_PINCODE`.

Label storage reuses the existing R2 variables (`R2_*`). If R2 is not configured a booking still succeeds and
the label is re-fetched from Amazon on demand.
