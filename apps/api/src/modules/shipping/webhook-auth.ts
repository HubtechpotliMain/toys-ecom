import { createHash, timingSafeEqual } from 'crypto';

/**
 * Shiprocket webhook authentication.
 *
 * Shiprocket does NOT sign its webhook bodies. Its dashboard
 * (Settings → Additional Settings → Webhooks) takes a URL, an "Auth Token Type"
 * header name, and a static token, and then sends that token verbatim in that
 * header on every delivery.
 *
 * The endpoint previously expected `x-shiprocket-hmac-sha256` holding an
 * HMAC-SHA256 of the raw body — a header Shiprocket never sends and a digest it
 * never computes. Every tracking update would have been rejected with 403, so
 * no order would ever have advanced to Shipped or Delivered from a webhook.
 *
 * A shared static token is weaker than a body signature: it authenticates the
 * caller but not the payload, so it must travel over HTTPS and be long and
 * random. That is the scheme the provider offers, so it is the scheme we verify
 * — correctly, rather than verifying a stronger scheme that never arrives.
 */

/**
 * Header names a Shiprocket webhook may carry the token in.
 *
 * The dashboard's "Auth Token Type" is a dropdown, so the exact header depends
 * on what the operator picked. Accepting the handful of plausible names means a
 * different choice in the dashboard does not silently 403 every delivery. This
 * does not weaken anything: the token itself must still match exactly, whichever
 * header carried it.
 */
export const WEBHOOK_TOKEN_HEADERS = [
  'x-api-key',
  'x-shiprocket-token',
  'x-webhook-token',
  'authorization',
] as const;

export type WebhookHeaders = Record<string, string | string[] | undefined>;

/** First non-empty candidate header value, with any `Bearer ` prefix stripped. */
export function extractWebhookToken(headers: WebhookHeaders): string {
  for (const name of WEBHOOK_TOKEN_HEADERS) {
    const raw = headers[name] ?? headers[name.toLowerCase()];
    const value = Array.isArray(raw) ? raw[0] : raw;
    if (!value) continue;
    const token = value.replace(/^Bearer\s+/i, '').trim();
    if (token) return token;
  }
  return '';
}

/**
 * Constant-time token comparison.
 *
 * Both sides are SHA-256'd first so the comparison is always over 32 bytes:
 * `timingSafeEqual` throws on length mismatch, and branching on that throw would
 * leak the expected token's length to anyone probing the endpoint.
 *
 * Fails closed when no secret is configured — an unset `SHIPROCKET_WEBHOOK_SECRET`
 * must never mean "accept everything" on a public, unauthenticated route.
 */
export function isValidWebhookToken(presented: string, expected: string | undefined): boolean {
  if (!expected) return false;
  if (!presented) return false;
  const a = createHash('sha256').update(presented).digest();
  const b = createHash('sha256').update(expected).digest();
  return timingSafeEqual(a, b);
}
