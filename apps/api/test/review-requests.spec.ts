import { describe, expect, it, vi } from 'vitest';
import { PgDialect } from 'drizzle-orm/pg-core';
import type { SQL } from 'drizzle-orm';
import {
  REVIEW_REQUEST_MAX_AGE_DAYS,
  ReviewRequestService,
  buildReviewRequestEmail,
  reviewRequestWindow,
} from '../src/modules/notifications/review-request.service';

const dialect = new PgDialect();
const NOW = new Date('2026-11-26T06:00:00.000Z');

/** A fake drizzle handle: answers each execute() from a queue, records the SQL. */
function fakeDb(answers: unknown[][]) {
  const queries: Array<{ sql: string; params: unknown[] }> = [];
  const execute = vi.fn(async (q: SQL) => {
    const { sql, params } = dialect.sqlToQuery(q);
    queries.push({ sql, params });
    return answers.shift() ?? [];
  });
  return { drizzle: { db: { execute } }, queries };
}

function service(opts: { enabled: boolean; answers?: unknown[][]; dispatch?: ReturnType<typeof vi.fn> }) {
  const { drizzle, queries } = fakeDb(opts.answers ?? []);
  const dispatch = opts.dispatch ?? vi.fn(async () => undefined);
  const config = {
    reviewRequests: { enabled: opts.enabled, delayDays: 3 },
    webAppUrl: 'https://www.example.com',
  };
  const queue = { enabled: false };
  const svc = new ReviewRequestService(config as never, queue as never, { dispatch } as never, drizzle as never);
  return { svc, queries, dispatch };
}

const due = [{ order_id: '11111111-1111-1111-1111-111111111111', order_number: 'KJ1001', user_id: '22222222-2222-2222-2222-222222222222' }];
const product = { product_id: 'p1', slug: 'musical-walker', name: ' Musical Baby Walker ' };

describe('review request window', () => {
  it('asks between the delay and the maximum age after delivery', () => {
    const w = reviewRequestWindow(NOW, 3);
    expect(w.dueBefore).toBe('2026-11-23T06:00:00.000Z');
    expect(new Date(w.notBefore).getTime()).toBe(NOW.getTime() - REVIEW_REQUEST_MAX_AGE_DAYS * 86_400_000);
  });
});

describe('review request email', () => {
  it('links the first product to its review section and escapes names', () => {
    const { subject, html } = buildReviewRequestEmail({
      webAppUrl: 'https://www.example.com/',
      orderNumber: 'KJ1001',
      firstName: 'Asha',
      products: [{ productId: 'p1', slug: 'walker', name: 'Walker <b>Pro</b>' }],
    });
    expect(subject).toBe('How is the Walker <b>Pro</b>? Tell other parents');
    expect(html).toContain('href="https://www.example.com/products/walker#reviews"');
    expect(html).toContain('Walker &lt;b&gt;Pro&lt;/b&gt;');
    expect(html).not.toContain('<b>Pro</b>');
    expect(html).toContain('Hi Asha,');
  });

  it('never offers an incentive or steers the rating', () => {
    const { html } = buildReviewRequestEmail({
      webAppUrl: 'https://www.example.com',
      orderNumber: 'KJ1001',
      products: [
        { productId: 'p1', slug: 'a', name: 'A' },
        { productId: 'p2', slug: 'b', name: 'B' },
      ],
    });
    expect(html).toMatch(/Good or bad/);
    expect(html).not.toMatch(/coupon|discount|reward|5[- ]star|cashback/i);
  });
});

describe('ReviewRequestService.run', () => {
  it('does nothing, and touches no table, while switched off', async () => {
    const { svc, queries, dispatch } = service({ enabled: false });
    const r = await svc.run(NOW);
    expect(r).toEqual({ enabled: false, due: 0, sent: 0, skippedNothingToReview: 0, failed: 0 });
    expect(queries).toHaveLength(0);
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('claims the order before sending, then emails through dispatch', async () => {
    const { svc, queries, dispatch } = service({
      enabled: true,
      answers: [due, [{ id: due[0]!.order_id }], [product], [{ first_name: 'Asha' }]],
    });
    const r = await svc.run(NOW);
    expect(r).toMatchObject({ due: 1, sent: 1, failed: 0 });

    // Order of statements: select due, claim, products, name.
    expect(queries[0]!.sql).toMatch(/FROM orders o/);
    expect(queries[0]!.params).toContain('2026-11-23T06:00:00.000Z');
    expect(queries[1]!.sql).toMatch(/^\s*UPDATE orders/);
    expect(queries[1]!.sql).toMatch(/\? 'reviewRequestSentAt'\)\s*RETURNING id/);
    expect(queries[2]!.sql).toMatch(/NOT EXISTS[\s\S]*FROM reviews r/);

    expect(dispatch).toHaveBeenCalledTimes(1);
    const payload = dispatch.mock.calls[0]![0] as { userId: string; type: string; linkUrl: string; email: { subject: string; html: string } };
    expect(payload.userId).toBe(due[0]!.user_id);
    expect(payload.type).toBe('review_request');
    expect(payload.linkUrl).toBe('/products/musical-walker#reviews');
    expect(payload.email.subject).toBe('How is the Musical Baby Walker? Tell other parents');
  });

  it('skips an order another run already claimed', async () => {
    const { svc, dispatch } = service({ enabled: true, answers: [due, []] });
    const r = await svc.run(NOW);
    expect(r).toMatchObject({ due: 1, sent: 0 });
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('claims but does not email when every product is already reviewed', async () => {
    const { svc, dispatch } = service({ enabled: true, answers: [due, [{ id: due[0]!.order_id }], []] });
    const r = await svc.run(NOW);
    expect(r).toMatchObject({ due: 1, sent: 0, skippedNothingToReview: 1 });
    expect(dispatch).not.toHaveBeenCalled();
  });

  it('counts a failed send and carries on', async () => {
    const dispatch = vi.fn(async () => {
      throw new Error('smtp down');
    });
    const { svc } = service({
      enabled: true,
      dispatch,
      answers: [due, [{ id: due[0]!.order_id }], [product], [{ first_name: null }]],
    });
    const r = await svc.run(NOW);
    expect(r).toMatchObject({ due: 1, sent: 0, failed: 1 });
  });
});
