import { describe, expect, it, vi } from 'vitest';
import { UsersService } from '../src/modules/users/users.service';

/**
 * The admin customers table fetched a flat 50 rows and paginated that slice at
 * pageSize 10 — so it displayed "Page 1 of 5" and every customer past the 50th
 * was unreachable by any control on the screen. Server-side paging needs a real
 * total, which this endpoint did not return.
 */

function build(total: number, rows: number) {
  const repo = {
    listCustomers: vi.fn(async () =>
      Array.from({ length: rows }, (_, i) => ({
        id: `u${i}`,
        email: `c${i}@example.com`,
        firstName: 'A',
        lastName: 'Customer',
        phone: null,
        orderCount: 2,
        totalSpent: '1000.00',
        createdAt: new Date('2026-01-01T00:00:00Z'),
      })),
    ),
    countCustomers: vi.fn(async () => total),
  };
  return { service: new UsersService(repo as never), repo };
}

describe('listCustomers pagination', () => {
  it('returns the full matching total, not just the rows on this page', async () => {
    const { service } = build(137, 25);
    const res = await service.listCustomers({ limit: 25, offset: 0 });
    expect(res.items).toHaveLength(25);
    expect(res.meta.total).toBe(137);
    // Without this the table can only ever page within one fetched slice.
    expect(res.meta.totalPages).toBe(6);
  });

  it('derives the current page from the offset', async () => {
    const { service } = build(137, 25);
    const res = await service.listCustomers({ limit: 25, offset: 50 });
    expect(res.meta.page).toBe(3);
    expect(res.meta.limit).toBe(25);
  });

  it('counts with the same filter the rows were selected with', async () => {
    const { service, repo } = build(4, 4);
    await service.listCustomers({ q: 'sharma', limit: 25 });
    // A count over a different predicate would give a page count that disagrees
    // with the rows.
    expect(repo.countCustomers).toHaveBeenCalledWith('sharma');
    expect(repo.listCustomers).toHaveBeenCalledWith({ q: 'sharma', limit: 25 });
  });

  it('reports one page when there are no matches, never zero', async () => {
    const { service } = build(0, 0);
    const res = await service.listCustomers({ limit: 25 });
    expect(res.items).toEqual([]);
    expect(res.meta.total).toBe(0);
    expect(res.meta.totalPages).toBe(1);
  });

  it('clamps the limit so a caller cannot request the whole table', async () => {
    const { service } = build(5000, 100);
    const res = await service.listCustomers({ limit: 100000 });
    expect(res.meta.limit).toBe(100);
  });

  it('maps rows to the admin shape', async () => {
    const { service } = build(1, 1);
    const res = await service.listCustomers({ limit: 25 });
    expect(res.items[0]).toMatchObject({
      id: 'u0',
      email: 'c0@example.com',
      orderCount: 2,
      totalSpent: '1000.00',
    });
    expect(res.items[0]?.createdAt).toBe('2026-01-01T00:00:00.000Z');
  });
});
