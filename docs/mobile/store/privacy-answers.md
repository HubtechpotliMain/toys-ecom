# Store privacy questionnaires — answers derived from the code

Source of truth is what the app actually sends (`apps/mobile/src/core/api/client.ts`, `src/core/analytics/analytics.ts`, `src/core/observability/sentry.ts`, `src/core/notifications/push.ts`). Update this file whenever those change.

## Data the app collects

| Data | Purpose | Linked to identity | Used for tracking | Where it goes |
|---|---|---|---|---|
| Name, email, phone | account, order fulfilment, support | yes | no | Khilona API |
| Shipping address | order fulfilment | yes | no | Khilona API (and the courier via the API) |
| Purchase history | order history, returns | yes | no | Khilona API |
| Device push token | transactional and (opt-in) promotional notifications | yes | no | Khilona API → Expo push service |
| Install id (`X-Device-Id`) | session list ("Sign out everywhere"), push de-duplication | yes | no | Khilona API |
| Guest id | anonymous cart/wishlist before login | no | no | Khilona API |
| Crash diagnostics (stack trace, device model, OS, app version) | stability | no (user id not attached) | no | Sentry |
| Product usage events (screen views, add to cart, purchase) | analytics for the store's own reporting | pseudonymous (session id) | no | Khilona API `/analytics` |
| Payment details | never touch the app; entered inside the Cashfree SDK sheet | — | — | Cashfree |

Not collected: precise location, contacts, photos (except a review photo the user explicitly picks — not enabled in v1), advertising id, health/financial data beyond order totals.

## Apple App Privacy (App Store Connect)

- Contact Info: Name, Email, Phone — Linked, App Functionality
- Purchases: Purchase History — Linked, App Functionality
- Identifiers: Device ID (install id) — Linked, App Functionality
- Diagnostics: Crash Data — Not linked, App Functionality
- Usage Data: Product Interaction — Not linked, Analytics (first-party)
- Data used to track you: **None** → no App Tracking Transparency prompt

## Google Play Data safety

- Collects: Name, Email, Phone, Address, Purchase history, Device or other IDs, Crash logs, App interactions
- Shared: Address and name with shipping partners (order fulfilment); payment handled by Cashfree
- Encrypted in transit: yes (HTTPS only; cleartext disabled outside dev builds)
- Deletion: Account → Profile → Delete account (calls the existing `DELETE /users/me` flow)
- Not a "designed for families" app; target audience adults (18+)

## Permissions requested

| Permission | Why | When |
|---|---|---|
| Notifications | order updates, opt-in offers | after first order or from Settings, never at launch |
| Network | all functionality | always |
| Android `VIBRATE` | notification haptics | via expo-notifications |

No camera, microphone, location, contacts, calendar or storage permissions in v1.
