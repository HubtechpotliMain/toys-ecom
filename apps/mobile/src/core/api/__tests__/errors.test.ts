import { ApiClientError, errorMessage, isApiClientError } from '../errors';

describe('ApiClientError.userMessage', () => {
  const http = (status: number, message = 'raw backend text', details?: { field: string; message: string }[]) =>
    new ApiClientError({ kind: 'http', status, message, details, path: '/x' });

  it('never shows raw backend text for server errors, rate limits or auth failures', () => {
    expect(http(500, 'TypeError: cannot read').userMessage).toMatch(/our side/);
    expect(http(503).userMessage).toMatch(/our side/);
    expect(http(429).userMessage).toMatch(/Too many requests/);
    expect(http(401).userMessage).toMatch(/sign in/i);
    expect(http(403).userMessage).toMatch(/access/);
    expect(http(404).userMessage).toMatch(/find/);
  });

  it('folds validation details into a readable sentence for 4xx business errors', () => {
    const e = http(400, 'Validation failed', [
      { field: 'postalCode', message: 'must be 6 digits' },
      { field: 'general', message: 'coupon expired' },
    ]);
    expect(e.userMessage).toBe('Validation failed — Postal Code: must be 6 digits; coupon expired');
  });

  it('describes transport failures in shopper language', () => {
    expect(new ApiClientError({ kind: 'network', message: 'fetch failed', path: '/x' }).userMessage).toMatch(/offline/);
    expect(new ApiClientError({ kind: 'timeout', message: 't', path: '/x' }).userMessage).toMatch(/too long/);
    expect(new ApiClientError({ kind: 'aborted', message: 'a', path: '/x' }).userMessage).toMatch(/cancelled/);
  });

  it('parses Retry-After and exposes typed predicates', () => {
    const e = ApiClientError.fromResponse('/x', 429, { success: false, data: null, error: { code: 'RATE_LIMITED', message: 'slow down' } } as never, '7');
    expect(e.retryAfterMs).toBe(7000);
    expect(e.isRateLimited).toBe(true);
    expect(e.code).toBe('RATE_LIMITED');
    expect(ApiClientError.fromResponse('/x', 500, null, 'not-a-number').retryAfterMs).toBeUndefined();
  });

  it('errorMessage falls back safely for unknown errors', () => {
    expect(errorMessage(new Error('stack trace'))).toBe('Something went wrong. Please try again.');
    expect(errorMessage('weird', 'Custom')).toBe('Custom');
    expect(isApiClientError(http(400))).toBe(true);
    expect(isApiClientError(new Error('x'))).toBe(false);
  });
});
