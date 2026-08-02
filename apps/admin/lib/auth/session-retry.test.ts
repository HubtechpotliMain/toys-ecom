import assert from 'node:assert/strict';
import { describe, it, beforeEach } from 'node:test';
import { ApiError, isAuthFailure } from '../api-client';
import { shouldRetryQuery } from '../query-client';
import { unsavedWorkRegistry } from '../unsaved-work';
import { sessionManager } from '../session-manager';
import { sanitizeAdminRedirect } from './safe-redirect';

describe('isAuthFailure / shouldRetryQuery', () => {
  it('treats 401 and SESSION_EXPIRED as auth failures', () => {
    assert.equal(isAuthFailure(new ApiError('x', 'UNAUTHORIZED', 401)), true);
    assert.equal(isAuthFailure(new ApiError('x', 'SESSION_EXPIRED', 401)), true);
    assert.equal(isAuthFailure(new ApiError('x', 'FORBIDDEN', 403)), false);
    assert.equal(isAuthFailure(new Error('nope')), false);
  });

  it('never retries auth failures', () => {
    const err = new ApiError('Session expired', 'SESSION_EXPIRED', 401);
    assert.equal(shouldRetryQuery(0, err), false);
    assert.equal(shouldRetryQuery(2, err), false);
  });

  it('retries non-auth failures up to max', () => {
    const err = new ApiError('boom', 'SERVER', 500);
    assert.equal(shouldRetryQuery(0, err), true);
    assert.equal(shouldRetryQuery(2, err), true);
    assert.equal(shouldRetryQuery(3, err), false);
  });
});

describe('unsavedWorkRegistry', () => {
  beforeEach(() => {
    unsavedWorkRegistry._reset();
  });

  it('tracks dirty forms for sign-out confirm', () => {
    assert.equal(unsavedWorkRegistry.hasDirty(), false);
    unsavedWorkRegistry.setDirty('wizard', true);
    assert.equal(unsavedWorkRegistry.hasDirty(), true);
    unsavedWorkRegistry.setDirty('wizard', false);
    assert.equal(unsavedWorkRegistry.hasDirty(), false);
  });
});

describe('sessionManager hard expiry', () => {
  beforeEach(() => {
    sessionManager._resetForTests();
    unsavedWorkRegistry._reset();
  });

  it('forceExpired is idempotent and sets returnTo', () => {
    sessionManager.forceExpired({ returnTo: '/products/123/edit', toast: false });
    assert.equal(sessionManager.getSnapshot().status, 'expired');
    assert.equal(sessionManager.getReturnTo(), '/products/123/edit');
    sessionManager.forceExpired({ returnTo: '/other', toast: false });
    assert.equal(sessionManager.getReturnTo(), '/products/123/edit');
  });

  it('reset clears expired latch', () => {
    sessionManager.forceExpired({ returnTo: '/dashboard', toast: false });
    sessionManager.reset();
    assert.equal(sessionManager.getSnapshot().status, 'healthy');
    assert.equal(sessionManager.isExpired(), false);
  });

  it('requestSignOut asks for confirm when dirty', async () => {
    unsavedWorkRegistry.setDirty('form-a', true);
    const result = await sessionManager.requestSignOut();
    assert.equal(result, 'needs_confirm');
  });
});

describe('sanitizeAdminRedirect (integration)', () => {
  it('keeps product edit path for return-to-page', () => {
    assert.equal(sanitizeAdminRedirect('/products/123/edit'), '/products/123/edit');
  });
});
