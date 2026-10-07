import { describe, expect, it } from 'vitest';
import {
  WEBHOOK_TOKEN_HEADERS,
  extractWebhookToken,
  isValidWebhookToken,
} from '../src/modules/shipping/webhook-auth';

const SECRET = 'a'.repeat(64);

describe('extractWebhookToken', () => {
  // The header depends on what the operator picked in Shiprocket's
  // "Auth Token Type" dropdown, so every plausible name must work.
  it('reads the token from any supported header', () => {
    for (const header of WEBHOOK_TOKEN_HEADERS) {
      expect(extractWebhookToken({ [header]: SECRET })).toBe(SECRET);
    }
  });

  it('strips a Bearer prefix, case-insensitively', () => {
    expect(extractWebhookToken({ authorization: `Bearer ${SECRET}` })).toBe(SECRET);
    expect(extractWebhookToken({ authorization: `bearer ${SECRET}` })).toBe(SECRET);
  });

  it('trims surrounding whitespace', () => {
    expect(extractWebhookToken({ 'x-api-key': `  ${SECRET}  ` })).toBe(SECRET);
  });

  it('handles a repeated header arriving as an array', () => {
    expect(extractWebhookToken({ 'x-api-key': [SECRET, 'other'] })).toBe(SECRET);
  });

  it('returns empty when no candidate header carries anything', () => {
    expect(extractWebhookToken({})).toBe('');
    expect(extractWebhookToken({ 'x-api-key': '' })).toBe('');
    expect(extractWebhookToken({ 'content-type': 'application/json' })).toBe('');
    expect(extractWebhookToken({ authorization: 'Bearer   ' })).toBe('');
  });

  it('prefers x-api-key, the header Shiprocket defaults to', () => {
    expect(extractWebhookToken({ 'x-api-key': SECRET, authorization: 'Bearer wrong' })).toBe(SECRET);
  });
});

describe('isValidWebhookToken', () => {
  it('accepts the exact configured token', () => {
    expect(isValidWebhookToken(SECRET, SECRET)).toBe(true);
  });

  it('rejects a wrong token', () => {
    expect(isValidWebhookToken('b'.repeat(64), SECRET)).toBe(false);
  });

  // Fail closed. On a @Public() route an unset secret must never mean
  // "accept everything".
  it('rejects everything when no secret is configured', () => {
    expect(isValidWebhookToken(SECRET, undefined)).toBe(false);
    expect(isValidWebhookToken(SECRET, '')).toBe(false);
    expect(isValidWebhookToken('', '')).toBe(false);
  });

  it('rejects an absent token even when a secret is configured', () => {
    expect(isValidWebhookToken('', SECRET)).toBe(false);
  });

  // timingSafeEqual throws on unequal buffer lengths; both sides are hashed to
  // 32 bytes first so a length mismatch returns false instead of throwing —
  // and so the expected token's length is not observable.
  it('does not throw on tokens of differing length', () => {
    expect(() => isValidWebhookToken('short', SECRET)).not.toThrow();
    expect(isValidWebhookToken('short', SECRET)).toBe(false);
    expect(isValidWebhookToken('x'.repeat(5000), SECRET)).toBe(false);
  });

  it('is exact — no trimming, case-folding or prefix matching', () => {
    expect(isValidWebhookToken(SECRET.toUpperCase(), SECRET)).toBe(false);
    expect(isValidWebhookToken(SECRET.slice(0, 63), SECRET)).toBe(false);
    expect(isValidWebhookToken(`${SECRET}x`, SECRET)).toBe(false);
  });
});

describe('end-to-end: what Shiprocket actually sends', () => {
  // Shiprocket's dashboard sends the configured token verbatim in the chosen
  // header. This is the shape the endpoint must accept.
  it('accepts a request configured as x-api-key in the dashboard', () => {
    const headers = { 'x-api-key': SECRET, 'content-type': 'application/json' };
    expect(isValidWebhookToken(extractWebhookToken(headers), SECRET)).toBe(true);
  });

  // The regression this change fixes: Shiprocket never sends an HMAC header, so
  // the old check rejected every delivery.
  it('no longer depends on an HMAC header Shiprocket never sends', () => {
    const headers = { 'x-api-key': SECRET };
    expect(headers).not.toHaveProperty('x-shiprocket-hmac-sha256');
    expect(isValidWebhookToken(extractWebhookToken(headers), SECRET)).toBe(true);
  });

  it('rejects an unauthenticated POST to the public route', () => {
    expect(isValidWebhookToken(extractWebhookToken({}), SECRET)).toBe(false);
  });
});
