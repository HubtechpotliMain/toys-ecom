import 'reflect-metadata';
import { BadRequestException, ConflictException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { OrdersAdminService } from '../src/modules/orders/orders-admin.service';
import { OrderEngineService } from '../src/modules/orders/order-engine/order-engine.service';
import { OrdersAdminController } from '../src/modules/orders/orders.controller';
import { IS_ADMIN_KEY, PERMISSIONS_KEY } from '../src/common/decorators';
import type { PaymentEvidence } from '../src/modules/orders/fulfillment/order-fulfillment-policy';

/**
 * OrdersAdminService with in-memory repositories and the REAL OrderEngineService,
 * so lifecycle rules and the status-conditional write are exercised for real.
 */
type Row = {
  id: string;
  orderNumber: string;
  status: string;
  paymentStatus: string;
  paymentMethod: string;
  fulfillmentStatus: string;
};

function setup(rows: Row[], evidence: Record<string, PaymentEvidence>) {
  const byId = new Map(rows.map((r) => [r.id, { ...r }]));
  const history: Array<Record<string, unknown>> = [];
  const repo = {
    findById: vi.fn(async (id: string) => (byId.has(id) ? [{ ...byId.get(id)! }] : [])),
    update: vi.fn(async (id: string, patch: Record<string, unknown>) => {
      Object.assign(byId.get(id)!, patch);
      return [byId.get(id)];
    }),
    updateIfStatus: vi.fn(async (id: string, expected: string, patch: Record<string, unknown>) => {
      const row = byId.get(id);
      if (!row || row.status !== expected) return [];
      Object.assign(row, patch);
      return [row];
    }),
    addStatusHistory: vi.fn(async (h: Record<string, unknown>) => {
      history.push(h);
      return [h];
    }),
    getStatusHistory: vi.fn(async () => [...history].reverse()),
  };
  const adminRepo = {
    // Mirrors the SQL: one conditional UPDATE restating every rule.
    claimCodCollection: vi.fn(async (id: string, amount: number) => {
      const row = byId.get(id) as (Row & { totalAmount?: string }) | undefined;
      if (!row || row.paymentMethod !== 'cod' || row.paymentStatus !== 'pending') return [];
      if (!['delivered', 'completed'].includes(row.status) || !evidence[id]?.codConfirmed) return [];
      if (Math.round(Number(row.totalAmount) * 100) !== Math.round(amount * 100)) return [];
      row.paymentStatus = 'captured';
      return [{ id, paymentStatus: 'captured' }];
    }),
    getPaymentEvidence: vi.fn(async (id: string) => evidence[id] ?? { verifiedCapture: false, codConfirmed: false }),
    getPaymentRecords: vi.fn(async () => ({ transactions: [], refunds: [] })),
    findForExport: vi.fn(async (ids: string[]) =>
      ids.filter((id) => byId.has(id)).map((id) => exportRow(byId.get(id)!, evidence[id])),
    ),
    listForExport: vi.fn(async () => rows.map((r) => exportRow(r, evidence[r.id]))),
  };
  const ordersService = {
    // manual_shipping.enabled off: courier_shipments is never read.
    courierReadsEnabled: async () => false,
    getOrderDetail: vi.fn(async (id: string) => ({ ...byId.get(id)!, shipment: null })),
    adminCancel: vi.fn(async () => undefined),
  };
  const engine = new OrderEngineService(repo as never);
  // Transaction fake with real rollback semantics: a throw restores the rows and
  // the history to what they were when the transaction began.
  const drizzle = {
    db: {
      transaction: async <T>(fn: (tx: unknown) => Promise<T>) => {
        const rowsBefore = new Map([...byId].map(([k, v]) => [k, { ...v }]));
        const historyLength = history.length;
        try {
          return await fn({ tx: true });
        } catch (err) {
          byId.clear();
          for (const [k, v] of rowsBefore) byId.set(k, v);
          history.length = historyLength;
          throw err;
        }
      },
    },
  };
  const svc = new OrdersAdminService(ordersService as never, repo as never, adminRepo as never, engine, drizzle as never);
  return { svc, repo, adminRepo, byId, history, engine };
}

function exportRow(r: Row, ev?: PaymentEvidence) {
  return {
    ...r,
    totalAmount: '499.00',
    codFee: '0.00',
    currency: 'INR',
    warehouseId: null,
    channel: 'web',
    createdAt: new Date('2026-10-18T05:00:00Z'),
    guestPhone: null,
    userId: null,
    shippingName: '=HYPERLINK("http://evil")',
    shippingPhone: '9876543210',
    shippingCity: 'Delhi',
    customerFirstName: null,
    customerLastName: null,
    customerEmail: null,
    customerPhone: null,
    itemCount: 1,
    unitCount: 2,
    verifiedCapture: ev?.verifiedCapture ?? false,
    codConfirmed: ev?.codConfirmed ?? false,
    shiprocketShipmentId: null,
    awbCode: null,
    labelUrl: null,
    shipmentStatus: null,
    courierName: null,
  };
}

const order = (id: string, status: string, paymentStatus: string, paymentMethod = 'online'): Row => ({
  id,
  orderNumber: `ORD-${id}`,
  status,
  paymentStatus,
  paymentMethod,
  fulfillmentStatus: 'unfulfilled',
});

describe('OrdersAdminService.transition', () => {
  it('refuses to dispatch an unpaid prepaid order even though the lifecycle allows the step', async () => {
    const { svc, byId } = setup([order('a', 'confirmed', 'pending')], {});
    await expect(svc.transition('a', 'processing', 'admin-1')).rejects.toBeInstanceOf(BadRequestException);
    expect(byId.get('a')!.status).toBe('confirmed');
  });

  it('refuses manual confirmation and manual refunds', async () => {
    const { svc } = setup([order('a', 'pending', 'pending'), order('b', 'confirmed', 'captured')], {
      b: { verifiedCapture: true, codConfirmed: false },
    });
    await expect(svc.transition('a', 'confirmed', 'admin-1')).rejects.toThrow(/verified payment/);
    await expect(svc.transition('b', 'refunded', 'admin-1')).rejects.toThrow(/refund workflow/);
  });

  it('re-reads payment evidence on every write (no stale eligibility)', async () => {
    const { svc, adminRepo } = setup([order('a', 'confirmed', 'captured')], {
      a: { verifiedCapture: true, codConfirmed: false },
    });
    await svc.transition('a', 'processing', 'admin-1');
    expect(adminRepo.getPaymentEvidence).toHaveBeenCalledWith('a');
  });

  it('moves a verified order forward and records the admin as actor', async () => {
    const { svc, byId, history } = setup([order('a', 'confirmed', 'captured')], {
      a: { verifiedCapture: true, codConfirmed: false },
    });
    await svc.transition('a', 'processing', 'admin-1');
    expect(byId.get('a')!.status).toBe('processing');
    expect(history.at(-1)).toMatchObject({ actorType: 'admin', actorId: 'admin-1', fromStatus: 'confirmed', toStatus: 'processing' });
  });

  it('rejects a concurrent transition instead of overwriting it', async () => {
    const { engine, repo, byId } = setup([order('a', 'confirmed', 'captured')], {});
    // Another writer moves the order between this transition's read and write.
    repo.findById.mockImplementationOnce(async () => {
      const snapshot = [{ ...byId.get('a')! }];
      byId.get('a')!.status = 'cancelled';
      return snapshot;
    });
    await expect(engine.transition({ orderId: 'a', toStatus: 'processing' })).rejects.toBeInstanceOf(ConflictException);
    expect(byId.get('a')!.status).toBe('cancelled');
  });
});

describe('manual delivery override', () => {
  const shipped = () => setup([order('a', 'shipped', 'captured')], { a: { verifiedCapture: true, codConfirmed: false } });

  it('requires a written reason', async () => {
    const { svc, byId } = shipped();
    await expect(svc.transition('a', 'delivered', 'admin-1')).rejects.toMatchObject({ response: { code: 'OVERRIDE_REASON_REQUIRED' } });
    await expect(svc.transition('a', 'delivered', 'admin-1', 'short')).rejects.toBeInstanceOf(BadRequestException);
    expect(byId.get('a')!.status).toBe('shipped');
  });

  it('applies with a reason and records it as an override in the audit trail', async () => {
    const { svc, byId, history } = shipped();
    await svc.transition('a', 'delivered', 'admin-1', 'Courier confirmed handover by phone, tracking stuck');
    expect(byId.get('a')!.status).toBe('delivered');
    expect(history.at(-1)).toMatchObject({
      actorType: 'admin',
      actorId: 'admin-1',
      toStatus: 'delivered',
      metadata: { source: 'manual_override', previousStatus: 'shipped' },
    });
    expect(String(history.at(-1)!.notes)).toContain('Manual delivered override');
  });

  it('cannot jump an unshipped order to delivered', async () => {
    const { svc } = setup([order('b', 'processing', 'captured')], { b: { verifiedCapture: true, codConfirmed: false } });
    await expect(svc.transition('b', 'delivered', 'admin-1', 'Courier confirmed by phone call')).rejects.toBeInstanceOf(BadRequestException);
  });
});

describe('OrdersAdminService bulk actions', () => {
  it('validates each order separately and reports every failure', async () => {
    const { svc, byId } = setup(
      [order('paid', 'confirmed', 'captured'), order('unpaid', 'confirmed', 'pending'), order('cod', 'confirmed', 'pending', 'cod')],
      { paid: { verifiedCapture: true, codConfirmed: false }, cod: { verifiedCapture: false, codConfirmed: true } },
    );
    const res = await svc.bulkTransition(['paid', 'unpaid', 'cod', 'missing'], 'processing', 'admin-1');
    expect(res).toMatchObject({ total: 4, succeeded: 2, failed: 2 });
    expect(res.results.find((r) => r.id === 'unpaid')).toMatchObject({ ok: false, orderNumber: 'ORD-unpaid' });
    expect(res.results.find((r) => r.id === 'missing')).toMatchObject({ ok: false, error: 'Order not found' });
    expect(byId.get('unpaid')!.status).toBe('confirmed');
    expect(byId.get('cod')!.status).toBe('processing');
  });

  it('never applies a delivery override in bulk', () => {
    const { svc } = setup([order('a', 'shipped', 'captured')], {});
    expect(() => svc.bulkTransition(['a'], 'delivered', 'admin-1')).toThrow(BadRequestException);
    expect(() => svc.bulkTransition(['a'], 'packed', 'admin-1')).toThrow(BadRequestException);
  });

  it('never accepts payment or confirmation statuses as a bulk target', async () => {
    const { svc } = setup([order('a', 'pending', 'pending')], {});
    expect(() => svc.bulkTransition(['a'], 'confirmed', 'admin-1')).toThrow(BadRequestException);
    expect(() => svc.bulkTransition(['a'], 'refunded', 'admin-1')).toThrow(BadRequestException);
  });

  it('caps a batch at 100 orders', async () => {
    const { svc } = setup([], {});
    const ids = Array.from({ length: 101 }, (_, i) => `id-${i}`);
    await expect(svc.bulkTransition(ids, 'processing', 'admin-1')).rejects.toThrow(/at most 100/);
  });
});

describe('OrdersAdminService.exportCsv', () => {
  it('passes the active view and filters to the query and labels payment state from evidence', async () => {
    const { svc, adminRepo } = setup(
      [order('a', 'confirmed', 'captured'), order('b', 'confirmed', 'captured')],
      { a: { verifiedCapture: true, codConfirmed: false } },
    );
    const query = { view: 'queue' as const, paymentMethod: 'online', search: 'ORD' };
    const { csv, count } = await svc.exportCsv({ query });
    expect(adminRepo.listForExport).toHaveBeenCalledWith({ ...query, includeCourier: false }, 2000);
    expect(count).toBe(2);
    const lines = csv.split('\n');
    expect(lines[0]).toContain('paymentState,fulfillmentEligible,nextAction');
    expect(lines[1]).toContain(',paid,yes,begin_processing,');
    expect(lines[2]).toContain(',verification_required,no,verify_payment,');
  });

  it('neutralises spreadsheet formulas in customer-supplied text', async () => {
    const { svc } = setup([order('a', 'confirmed', 'captured')], {});
    const { csv } = await svc.exportCsv({ orderIds: ['a'] });
    expect(csv).toContain(`"'=HYPERLINK(""http://evil"")"`);
  });
});

describe('OrdersAdminService.recordCodCollection', () => {
  const cod = (id: string, status: string, paymentStatus = 'pending') =>
    ({
      ...order(id, status, paymentStatus, 'cod'),
      totalAmount: '508.00',
      createdAt: new Date('2026-10-10T05:00:00Z'),
    }) as Row;
  const confirmed = { verifiedCapture: false, codConfirmed: true };
  const input = { amount: 508, reference: 'UTR123456', collectedOn: '2026-10-15' };

  it('records the full collection on a delivered, confirmed COD order with an audit row', async () => {
    const { svc, byId, history } = setup([cod('a', 'delivered')], { a: confirmed });
    await svc.recordCodCollection('a', 'admin-1', input);
    expect(byId.get('a')!.paymentStatus).toBe('captured');
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({
      eventType: 'payment',
      paymentStatusFrom: 'pending',
      paymentStatusTo: 'captured',
      actorType: 'admin',
      actorId: 'admin-1',
      metadata: { source: 'cod_collection', reference: 'UTR123456', amount: '508.00', collectedOn: '2026-10-15' },
    });
  });

  it('is idempotent for a repeat with the same reference, and refuses a different one', async () => {
    const { svc, history } = setup([cod('a', 'delivered')], { a: confirmed });
    await svc.recordCodCollection('a', 'admin-1', input);
    await svc.recordCodCollection('a', 'admin-1', input);
    expect(history).toHaveLength(1);
    await expect(svc.recordCodCollection('a', 'admin-1', { ...input, reference: 'UTR999' })).rejects.toBeInstanceOf(ConflictException);
    expect(history).toHaveLength(1);
  });

  it('refuses a short or excess amount without changing anything', async () => {
    const { svc, byId, history } = setup([cod('a', 'delivered')], { a: confirmed });
    await expect(svc.recordCodCollection('a', 'admin-1', { ...input, amount: 500 })).rejects.toThrow(/must equal the order total of ₹508.00/);
    await expect(svc.recordCodCollection('a', 'admin-1', { ...input, amount: 508.01 })).rejects.toBeInstanceOf(BadRequestException);
    expect(byId.get('a')!.paymentStatus).toBe('pending');
    expect(history).toHaveLength(0);
  });

  it('refuses before delivery, on unconfirmed COD, and on prepaid orders', async () => {
    const { svc } = setup(
      [cod('shipped', 'shipped'), cod('unconfirmed', 'delivered'), order('prepaid', 'delivered', 'pending')],
      { shipped: confirmed },
    );
    await expect(svc.recordCodCollection('shipped', 'admin-1', input)).rejects.toThrow(/only after delivery/);
    await expect(svc.recordCodCollection('unconfirmed', 'admin-1', input)).rejects.toThrow(/never confirmed/);
    await expect(svc.recordCodCollection('prepaid', 'admin-1', input)).rejects.toThrow(/prepaid/);
  });

  it('validates the collection date', async () => {
    const { svc } = setup([cod('a', 'delivered')], { a: confirmed });
    await expect(svc.recordCodCollection('a', 'admin-1', { ...input, collectedOn: '2099-01-01' })).rejects.toThrow(/future/);
    await expect(svc.recordCodCollection('a', 'admin-1', { ...input, collectedOn: '2026-10-01' })).rejects.toThrow(/before the order/);
    await expect(svc.recordCodCollection('a', 'admin-1', { ...input, collectedOn: '2026-02-30' })).rejects.toThrow(/not a real date/);
  });

  it('rolls back and reports a conflict when the order changes between check and write', async () => {
    const { svc, adminRepo, byId, history } = setup([cod('a', 'delivered')], { a: confirmed });
    adminRepo.claimCodCollection.mockResolvedValueOnce([]);
    await expect(svc.recordCodCollection('a', 'admin-1', input)).rejects.toBeInstanceOf(ConflictException);
    expect(byId.get('a')!.paymentStatus).toBe('pending');
    expect(history).toHaveLength(0);
  });

  it('exposes whether collection can be recorded on the detail payload', async () => {
    const { svc } = setup([cod('a', 'delivered'), cod('b', 'shipped')], { a: confirmed, b: confirmed });
    expect((await svc.detail('a')).codCollection).toEqual({ expectedAmount: '508.00', blocker: null });
    expect((await svc.detail('b')).codCollection?.blocker?.code).toBe('COD_NOT_DELIVERED');
  });
});

describe('admin orders routes', () => {
  it('every admin orders route requires admin and a permission', () => {
    expect(Reflect.getMetadata(IS_ADMIN_KEY, OrdersAdminController)).toBe(true);
    const proto = OrdersAdminController.prototype as unknown as Record<string, unknown>;
    const handlers = Object.getOwnPropertyNames(proto).filter((k) => k !== 'constructor');
    expect(handlers).toEqual(expect.arrayContaining(['overview', 'list', 'detail', 'updateStatus', 'bulkStatus', 'exportCsv']));
    for (const name of handlers) {
      const perms = Reflect.getMetadata(PERMISSIONS_KEY, proto[name] as object) as string[] | undefined;
      expect(perms?.length, `${name} must declare a permission`).toBeGreaterThan(0);
    }
    expect(Reflect.getMetadata(PERMISSIONS_KEY, proto['updateStatus'] as object)).toEqual(['orders:update']);
    expect(Reflect.getMetadata(PERMISSIONS_KEY, proto['bulkCancel'] as object)).toEqual(['orders:cancel']);
    // Marking money as received is a payments-level action, like gateway refunds.
    expect(Reflect.getMetadata(PERMISSIONS_KEY, proto['recordCodCollection'] as object)).toEqual(['payments:write']);
  });
});
