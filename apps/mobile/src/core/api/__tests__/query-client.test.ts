import { createQueryClient, shouldPersistQuery } from '../query-client';
import { ApiClientError } from '../errors';

describe('query client policy', () => {
  it('persists only public catalogue roots — never carts, orders, addresses or notifications', () => {
    expect(shouldPersistQuery(['home', 'data'])).toBe(true);
    expect(shouldPersistQuery(['product', 'blocks'])).toBe(true);
    expect(shouldPersistQuery(['categories', 'tree'])).toBe(true);
    expect(shouldPersistQuery(['cart', 'current'])).toBe(false);
    expect(shouldPersistQuery(['orders', 'list', {}])).toBe(false);
    expect(shouldPersistQuery(['account', 'addresses'])).toBe(false);
    expect(shouldPersistQuery(['notifications', 'list'])).toBe(false);
    expect(shouldPersistQuery(['wishlist'])).toBe(false);
    expect(shouldPersistQuery([{ odd: true }])).toBe(false);
  });

  it('retries a query once on server errors but never on 4xx or rate limits', () => {
    const retry = createQueryClient().getDefaultOptions().queries?.retry as (n: number, e: unknown) => boolean;
    const http = (status: number) => new ApiClientError({ kind: 'http', status, message: 'x', path: '/p' });
    expect(retry(0, http(500))).toBe(true);
    expect(retry(1, http(500))).toBe(false);
    expect(retry(0, http(401))).toBe(false);
    expect(retry(0, http(404))).toBe(false);
    expect(retry(0, http(400))).toBe(false);
    expect(retry(0, http(429))).toBe(false);
    expect(retry(0, new ApiClientError({ kind: 'network', message: 'n', path: '/p' }))).toBe(true);
  });

  it('fails mutations fast while offline instead of queuing them', () => {
    expect(createQueryClient().getDefaultOptions().mutations?.networkMode).toBe('always');
  });
});
