/**
 * Meta Pixel id. Loading, consent and every event live elsewhere:
 *   - lib/analytics/consent-bootstrap.ts loads fbevents.js only after marketing
 *     consent, owns `fbq('init')` and the first PageView, and neutralises the
 *     duplicate pixel tag inside the GTM container;
 *   - lib/analytics/events.ts sends ViewContent, Search, AddToCart,
 *     InitiateCheckout, AddPaymentInfo and Purchase.
 */
export const META_PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID ?? '1369075972066142';
