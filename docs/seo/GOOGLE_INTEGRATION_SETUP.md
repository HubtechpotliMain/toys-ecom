# Google Integration Setup

**Status on 24 Nov 2026:** the code is written and unit-tested. It has **never been run against Google**, because no credentials exist. Until the steps below are done, the admin shows each source as "not connected" and shows no figures.

One read-only service account covers Search Console and GA4. PageSpeed uses a separate API key. Merchant Center is not built.

## What you get

Admin → SEO → **Google data**, refreshed weekly by the worker, or on demand with "Pull data now".

| Source | Shown |
|---|---|
| Search Console | Clicks, impressions, click-through and position for the last 28 days against the 28 before; top pages and queries; pages and queries that are seen often but rarely clicked, sit just off page one, are losing clicks or gaining them; sitemap status |
| GA4 | Organic-search sessions, engaged sessions, product views, add-to-carts, checkouts, purchases, revenue, conversion rate; top organic landing pages |
| PageSpeed | Real-user Core Web Vitals (75th percentile) for the homepage and `/products`, shown apart from the one-off lab score |

## Steps

### 1. Create the service account (about 5 minutes)

1. Open Google Cloud Console → pick or create a project.
2. APIs & Services → Library → enable **Google Search Console API** and **Google Analytics Data API**.
3. IAM & Admin → Service Accounts → Create. Name it, for example, `seo-reader`. Give it no project roles.
4. Open the account → Keys → Add key → JSON. A file downloads. Treat it like a password.

### 2. Give it read access

- **Search Console:** Settings → Users and permissions → Add user → the service account's email → permission **Restricted**.
- **GA4:** Admin → Property access management → Add → the same email → role **Viewer**.

### 3. PageSpeed key (optional)

Cloud Console → APIs & Services → enable **PageSpeed Insights API** → Credentials → Create API key. Restrict the key to that API.

### 4. Set four variables on Railway, on **both** the API and the worker

| Variable | Value |
|---|---|
| `GOOGLE_SERVICE_ACCOUNT_JSON` | The whole JSON key file, or base64 of it (base64 avoids quoting problems) |
| `GSC_SITE_URL` | The property exactly as Search Console names it: `sc-domain:khilonajunction.com` for a domain property, or `https://www.khilonajunction.com/` for a URL-prefix property |
| `GA4_PROPERTY_ID` | The numeric property id (GA4 Admin → Property details) |
| `PAGESPEED_API_KEY` | The key from step 3 |

PowerShell, to produce the base64 form:

```powershell
[Convert]::ToBase64String([IO.File]::ReadAllBytes("C:\path\to\key.json"))
```

Do not commit the key file. Do not put any of these in a `NEXT_PUBLIC_` variable.

### 5. Check it

1. Redeploy both Railway services so they read the new variables.
2. Admin → SEO → Google data. Each connected source reads "connected".
3. Press **Pull data now**. A source that fails shows Google's own error text. The usual causes: the service account was not added in Search Console or GA4; `GSC_SITE_URL` does not match the property name exactly.

## What is not covered

| Item | Why |
|---|---|
| Merchant Center disapprovals and warnings | Needs the Content API and your Merchant Center account id. The feed itself is healthy (749 items, checked live) |
| URL Inspection (per-URL index status) | The API allows 2,000 calls a day per property; worth adding once the basics are connected |
| Search Console "Pages" indexing report | Google does not offer it through the API. Read it in the Search Console screen |

## Security notes

- Both scopes requested are read-only (`webmasters.readonly`, `analytics.readonly`).
- The key is read only on the server. The admin API returns the service account's email address and nothing else from the key.
- Removing the service account's access in Search Console or GA4 disconnects it at once.
