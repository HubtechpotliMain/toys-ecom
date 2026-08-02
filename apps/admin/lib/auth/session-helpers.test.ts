import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { getJwtExpiryMs, isJwtExpired, msUntilSessionWarn, SESSION_WARN_BEFORE_MS } from './jwt-expiry';
import { sanitizeAdminRedirect } from './safe-redirect';

function b64url(obj: object): string {
  const json = JSON.stringify(obj);
  return Buffer.from(json, 'utf8')
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function fakeJwt(expSec: number): string {
  return `hdr.${b64url({ exp: expSec })}.sig`;
}

describe('jwt-expiry', () => {
  it('reads exp from JWT payload', () => {
    const exp = Math.floor(Date.now() / 1000) + 3600;
    const ms = getJwtExpiryMs(fakeJwt(exp));
    assert.equal(ms, exp * 1000);
  });

  it('schedules warn SESSION_WARN_BEFORE_MS before exp', () => {
    const now = Date.now();
    const expSec = Math.floor(now / 1000) + 120;
    const until = msUntilSessionWarn(fakeJwt(expSec), now);
    assert.ok(until != null);
    assert.ok(Math.abs(until! - (120_000 - SESSION_WARN_BEFORE_MS)) < 2_000);
  });

  it('detects expired JWT with skew', () => {
    const exp = Math.floor(Date.now() / 1000) - 10;
    assert.equal(isJwtExpired(fakeJwt(exp)), true);
  });
});

describe('sanitizeAdminRedirect', () => {
  it('allows relative paths', () => {
    assert.equal(sanitizeAdminRedirect('/products/123/edit'), '/products/123/edit');
    assert.equal(sanitizeAdminRedirect('/orders?tab=open'), '/orders?tab=open');
  });

  it('rejects open redirects', () => {
    assert.equal(sanitizeAdminRedirect('https://evil.com'), '/dashboard');
    assert.equal(sanitizeAdminRedirect('//evil.com'), '/dashboard');
    assert.equal(sanitizeAdminRedirect('/login'), '/dashboard');
  });
});
