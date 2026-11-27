import { BadRequestException, ConflictException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import { createDatabase, withTransaction } from '@repo/database';
import { DRIZZLE } from '../../common/constants';
import { OrdersService } from './orders.service';
import { OrdersRepository } from './orders.repository';
import { OrdersAdminRepository, type AdminOrderQuery } from './orders-admin.repository';
import { OrderEngineService } from './order-engine/order-engine.service';
import { canTransitionStatus, getAllowedTransitions } from './order-engine/order-lifecycle';
import {
  ADMIN_MANUAL_TARGETS,
  MANUAL_OVERRIDE_TARGETS,
  OVERRIDE_REASON_MIN,
  adminTransitionBlocker,
  codCollectionBlocker,
  allowedAdminTransitions,
  assessFulfillment,
  type PaymentEvidence,
} from './fulfillment/order-fulfillment-policy';
import { BUSINESS_TIMEZONE } from './fulfillment/order-views.sql';

const BULK_MAX = 100;
const EXPORT_MAX = 2000;

type AdminRow = Awaited<ReturnType<OrdersAdminRepository['list']>>['rows'][number];

export interface BulkResult {
  total: number;
  succeeded: number;
  failed: number;
  results: Array<{ id: string; orderNumber?: string; ok: boolean; error?: string }>;
}

function customerName(row: AdminRow): string {
  const first = row.customerFirstName?.trim();
  const last = row.customerLastName?.trim();
  if (first || last) return [first, last].filter(Boolean).join(' ');
  if (row.shippingName?.trim()) return row.shippingName.trim();
  const phone = row.customerPhone ?? row.guestPhone ?? row.shippingPhone;
  if (phone) return `+91 ${phone.slice(-10, -5)} ${phone.slice(-5)}`;
  return row.customerEmail ?? 'Guest';
}

/** `YYYY-MM-DD` collection date: not in the future (IST) and not before the order existed. */
function parseCollectedOn(value: string, orderCreatedAt: Date): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value ?? '').trim());
  if (!m) throw new BadRequestException('Collection date must be YYYY-MM-DD.');
  const day = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (day.toISOString().slice(0, 10) !== value.trim()) throw new BadRequestException('Collection date is not a real date.');
  const istToday = new Date(Date.now() + 330 * 60 * 1000).toISOString().slice(0, 10);
  const orderDay = new Date(orderCreatedAt.getTime() + 330 * 60 * 1000).toISOString().slice(0, 10);
  if (value.trim() > istToday) throw new BadRequestException('Collection date cannot be in the future.');
  if (value.trim() < orderDay) throw new BadRequestException('Collection date cannot be before the order was placed.');
  return day;
}

function evidenceOf(row: { verifiedCapture: unknown; codConfirmed: unknown; refundPending?: unknown }): PaymentEvidence {
  return {
    verifiedCapture: Boolean(row.verifiedCapture),
    codConfirmed: Boolean(row.codConfirmed),
    refundPending: Boolean(row.refundPending),
  };
}

type Thumb = { imageUrl: string | null; productName: string };

/**
 * Admin Orders screen: views, counts, guarded transitions, bulk actions and
 * export. Every classification goes through order-fulfillment-policy.ts with
 * evidence selected by OrdersAdminRepository; nothing trusts a client-supplied
 * payment or fulfillment state.
 */
@Injectable()
export class OrdersAdminService {
  constructor(
    private readonly orders: OrdersService,
    private readonly repo: OrdersRepository,
    private readonly adminRepo: OrdersAdminRepository,
    private readonly engine: OrderEngineService,
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
  ) {}

  private present(row: AdminRow, thumb?: Thumb | null) {
    const evidence = evidenceOf(row);
    const assessment = assessFulfillment(row, evidence, row);
    return {
      id: row.id,
      orderNumber: row.orderNumber,
      customerName: customerName(row),
      customerEmail: row.customerEmail ?? '',
      customerPhone: row.customerPhone ?? row.guestPhone ?? row.shippingPhone ?? null,
      shippingCity: row.shippingCity,
      status: row.status,
      paymentStatus: row.paymentStatus,
      fulfillmentStatus: row.fulfillmentStatus,
      paymentMethod: row.paymentMethod,
      paymentState: assessment.paymentState,
      paymentSettled: assessment.paymentSettled,
      fulfillmentEligible: assessment.eligible,
      stage: assessment.stage,
      nextAction: assessment.nextAction,
      blocker: assessment.blocker,
      totalAmount: row.totalAmount,
      codFee: row.codFee,
      currency: row.currency,
      itemCount: row.itemCount,
      unitCount: row.unitCount,
      warehouseId: row.warehouseId,
      channel: row.channel,
      shipment: row.shiprocketShipmentId || row.shipmentStatus
        ? {
            status: row.shipmentStatus,
            awbCode: row.awbCode,
            courierName: row.courierName,
            hasLabel: Boolean(row.labelUrl),
            created: Boolean(row.shiprocketShipmentId),
          }
        : null,
      courierShipment: row.courierShipment
        ? { ...row.courierShipment, manual: row.courierShipment.provider === 'manual' }
        : null,
      thumbnail: thumb ?? null,
      createdAt: row.createdAt.toISOString(),
    };
  }

  async list(query: AdminOrderQuery) {
    const { rows, total, page, limit } = await this.adminRepo.list({ ...query, includeCourier: await this.orders.courierReadsEnabled() });
    // One batched lookup for the whole page (no per-row queries): the first
    // line item's product image, for the row thumbnail.
    const items = await this.repo.getItemsForOrders(rows.map((r) => r.id));
    const first = new Map<string, Thumb>();
    for (const item of items) {
      if (!first.has(item.orderId)) first.set(item.orderId, { imageUrl: item.imageUrl, productName: item.productName });
    }
    return {
      items: rows.map((r) => this.present(r, first.get(r.id))),
      pagination: { page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) },
      view: query.view ?? 'all',
    };
  }

  async overview(query: AdminOrderQuery) {
    const includeCourier = await this.orders.courierReadsEnabled();
    const [tabs, cards] = await Promise.all([this.adminRepo.tabCounts({ ...query, includeCourier }), this.adminRepo.cards()]);
    const c = cards.row;
    return {
      tabs,
      cards: {
        toProcess: { count: c?.toProcessCount ?? 0, value: c?.toProcessValue ?? '0' },
        processing: { count: c?.processingCount ?? 0 },
        readyToShip: { count: c?.readyToShipCount ?? 0, value: c?.readyToShipValue ?? '0' },
        inTransit: { count: c?.inTransitCount ?? 0, value: c?.inTransitValue ?? '0' },
        deliveredToday: { count: c?.deliveredTodayCount ?? 0, previous: c?.deliveredYesterdayCount ?? 0 },
        paymentIssues: { count: c?.paymentIssuesCount ?? 0, value: c?.paymentIssuesValue ?? '0' },
        codToCollect: {
          count: c?.codToCollectCount ?? 0,
          value: c?.codToCollectValue ?? '0',
          deliveredUnrecordedCount: c?.codUnrecordedCount ?? 0,
          deliveredUnrecordedValue: c?.codUnrecordedValue ?? '0',
        },
        prepaidCollected: { today: c?.prepaidCollectedToday ?? '0', yesterday: c?.prepaidCollectedYesterday ?? '0' },
        codCollected: { today: c?.codCollectedToday ?? '0', yesterday: c?.codCollectedYesterday ?? '0' },
        placedToday: c?.placedToday ?? 0,
      },
      currency: 'INR',
      timezone: BUSINESS_TIMEZONE,
      dayStart: cards.dayStart.toISOString(),
      generatedAt: new Date().toISOString(),
    };
  }

  async detail(id: string) {
    const order = await this.orders.getOrderDetail(id);
    const [evidence, records] = await Promise.all([
      this.adminRepo.getPaymentEvidence(id),
      this.adminRepo.getPaymentRecords(id),
    ]);
    // Admins (no userId) always get the legacy Shiprocket shipment shape.
    const legacy = order.shipment as { shiprocketShipmentId?: string | null; awbCode?: string | null; labelUrl?: string | null } | null;
    const shipmentFacts = legacy
      ? {
          shiprocketShipmentId: legacy.shiprocketShipmentId ?? null,
          awbCode: legacy.awbCode ?? null,
          labelUrl: legacy.labelUrl ?? null,
        }
      : null;
    const assessment = assessFulfillment(order, evidence, shipmentFacts);
    return {
      ...order,
      // Superseded for admins by adminTransitions, which applies the payment
      // policy; kept so older admin builds still render.
      allowedTransitions: allowedAdminTransitions(order, evidence, getAllowedTransitions(order.status), canTransitionStatus),
      adminTransitions: allowedAdminTransitions(order, evidence, getAllowedTransitions(order.status), canTransitionStatus),
      fulfillment: { ...assessment, evidence },
      payments: records.transactions.map((t) => ({ ...t, createdAt: t.createdAt.toISOString(), updatedAt: t.updatedAt.toISOString() })),
      refunds: records.refunds.map((r) => ({
        ...r,
        processedAt: r.processedAt ? r.processedAt.toISOString() : null,
        createdAt: r.createdAt.toISOString(),
      })),
      codCollection: order.paymentMethod === 'cod'
        ? { expectedAmount: order.totalAmount, blocker: codCollectionBlocker(order, evidence) }
        : null,
    };
  }

  /**
   * Hand-set a fulfillment status. The policy refuses confirmation, refunds,
   * cancellation and anything on an order whose payment is not settled — the
   * frontend hides those buttons, but this is the check that matters.
   */
  async transition(id: string, status: string, adminId: string, notes?: string) {
    const [order] = await this.repo.findById(id);
    if (!order) throw new NotFoundException('Order not found');
    const evidence = await this.adminRepo.getPaymentEvidence(id);
    const blocker = adminTransitionBlocker(order, evidence, status, canTransitionStatus);
    if (blocker) throw new BadRequestException({ message: blocker.message, code: blocker.code });
    // Delivery should come from the courier's verified events. Setting it by hand
    // is an exception path: it needs a written reason and leaves an audit trail
    // that says it was an override.
    const isOverride = (MANUAL_OVERRIDE_TARGETS as readonly string[]).includes(status);
    const reason = notes?.trim() ?? '';
    if (isOverride && reason.length < OVERRIDE_REASON_MIN) {
      throw new BadRequestException({
        code: 'OVERRIDE_REASON_REQUIRED',
        message: `Marking an order "${status}" by hand overrides the courier's tracking. Enter a reason of at least ${OVERRIDE_REASON_MIN} characters.`,
      });
    }
    await this.engine.transition({
      orderId: id,
      toStatus: status,
      actorType: 'admin',
      actorId: adminId,
      notes: isOverride ? `Manual ${status} override: ${reason}` : (reason || `Status updated to ${status}`),
      metadata: isOverride
        ? { source: 'manual_override', reason, previousStatus: order.status }
        : { source: 'admin_manual' },
    });
    return this.detail(id);
  }

  /**
   * Records that the courier's COD cash for a delivered order was received
   * (e.g. a Shiprocket COD remittance). This is the only path that turns a COD
   * order's payment into "received"; it never runs on a guess.
   *
   * - Full order total only, to the paisa — a short or excess collection is
   *   refused so it gets investigated, not recorded.
   * - A remittance reference (UTR / Shiprocket remittance id) is mandatory, so
   *   every recorded rupee traces back to a bank or courier record.
   * - The status UPDATE and its audit row commit together. A repeat submit
   *   with the same reference returns the order unchanged (idempotent); a
   *   different reference on an already-collected order is a 409.
   */
  async recordCodCollection(
    id: string,
    adminId: string,
    input: { amount: number; reference: string; collectedOn: string; notes?: string },
  ) {
    const [order] = await this.repo.findById(id);
    if (!order) throw new NotFoundException('Order not found');
    const reference = input.reference.trim();

    if (order.paymentMethod === 'cod' && order.paymentStatus === 'captured') {
      const history = await this.repo.getStatusHistory(id);
      const previous = history.find(
        (h) => (h.metadata as { source?: string } | null)?.source === 'cod_collection',
      );
      const previousRef = (previous?.metadata as { reference?: string } | undefined)?.reference;
      if (previousRef && previousRef === reference) return this.detail(id);
      throw new ConflictException({
        message: `COD collection is already recorded for this order${previousRef ? ` (reference ${previousRef})` : ''}.`,
        code: 'COD_ALREADY_COLLECTED',
      });
    }

    const evidence = await this.adminRepo.getPaymentEvidence(id);
    const blocker = codCollectionBlocker(order, evidence, input.amount);
    if (blocker) throw new BadRequestException({ message: blocker.message, code: blocker.code });
    const collectedOn = parseCollectedOn(input.collectedOn, order.createdAt);

    await withTransaction(this.drizzle.db, async (tx) => {
      const [claimed] = await this.adminRepo.claimCodCollection(id, input.amount, tx);
      if (!claimed) {
        throw new ConflictException({
          message: 'This order changed while you were recording the collection. Refresh and check it again.',
          code: 'COD_COLLECTION_CONFLICT',
        });
      }
      await this.repo.addStatusHistory(
        {
          orderId: id,
          eventType: 'payment',
          fromStatus: order.status,
          toStatus: order.status,
          paymentStatusFrom: order.paymentStatus,
          paymentStatusTo: 'captured',
          fulfillmentStatusFrom: order.fulfillmentStatus,
          fulfillmentStatusTo: order.fulfillmentStatus,
          actorType: 'admin',
          actorId: adminId,
          createdBy: adminId,
          notes: `COD collection recorded — ₹${input.amount.toFixed(2)}, ref ${reference}${input.notes ? ` · ${input.notes.trim()}` : ''}`,
          metadata: {
            source: 'cod_collection',
            reference,
            amount: input.amount.toFixed(2),
            collectedOn: collectedOn.toISOString().slice(0, 10),
          },
        },
        tx,
      );
    });
    return this.detail(id);
  }

  private async eachOrder(
    orderIds: string[],
    run: (id: string) => Promise<unknown>,
  ): Promise<BulkResult> {
    const ids = [...new Set(orderIds)];
    if (!ids.length) throw new BadRequestException('No orders selected');
    if (ids.length > BULK_MAX) throw new BadRequestException(`Select at most ${BULK_MAX} orders per bulk action`);
    const numbers = new Map((await this.adminRepo.findForExport(ids)).map((r) => [r.id, r.orderNumber]));
    const results: BulkResult['results'] = [];
    // Sequential on purpose: each order is validated and transitioned on its
    // own, so one invalid order fails alone and never takes the batch with it.
    for (const id of ids) {
      if (!numbers.has(id)) {
        results.push({ id, ok: false, error: 'Order not found' });
        continue;
      }
      try {
        await run(id);
        results.push({ id, orderNumber: numbers.get(id), ok: true });
      } catch (err) {
        results.push({
          id,
          orderNumber: numbers.get(id),
          ok: false,
          error: err instanceof Error ? err.message : 'Failed',
        });
      }
    }
    return {
      total: ids.length,
      succeeded: results.filter((r) => r.ok).length,
      failed: results.filter((r) => !r.ok).length,
      results,
    };
  }

  bulkTransition(orderIds: string[], status: string, adminId: string, notes?: string) {
    // Bulk may only start work. Delivery overrides need a per-order reason and
    // are never applied in bulk.
    if (status !== 'processing' || !(ADMIN_MANUAL_TARGETS as readonly string[]).includes(status)) {
      throw new BadRequestException(`"${status}" cannot be applied as a bulk status.`);
    }
    return this.eachOrder(orderIds, (id) => this.transition(id, status, adminId, notes ?? `Bulk status → ${status}`));
  }

  bulkCancel(orderIds: string[], adminId: string, reason?: string) {
    return this.eachOrder(orderIds, (id) => this.orders.adminCancel(id, adminId, reason ?? 'Bulk cancelled by admin'));
  }

  async exportCsv(input: { orderIds?: string[]; query?: AdminOrderQuery }) {
    const rows = input.orderIds?.length
      ? await this.adminRepo.findForExport([...new Set(input.orderIds)].slice(0, EXPORT_MAX))
      : await this.adminRepo.listForExport({ ...(input.query ?? {}), includeCourier: await this.orders.courierReadsEnabled() }, EXPORT_MAX);

    const header = [
      'orderNumber',
      'createdAt',
      'status',
      'paymentMethod',
      'paymentStatus',
      'paymentState',
      'fulfillmentEligible',
      'nextAction',
      'fulfillmentStatus',
      'shipmentStatus',
      'awbCode',
      'channel',
      'warehouseId',
      'customerName',
      'customerEmail',
      'customerPhone',
      'items',
      'units',
      'codFee',
      'totalAmount',
      'currency',
    ];
    const escape = (v: unknown) => {
      let s = v == null ? '' : String(v);
      // Spreadsheet formula injection: a customer-supplied name starting with
      // =, +, - or @ would execute when the CSV is opened.
      if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
      return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [
      header.join(','),
      ...rows.map((row) => {
        const o = this.present(row);
        return [
          o.orderNumber,
          o.createdAt,
          o.status,
          o.paymentMethod,
          o.paymentStatus,
          o.paymentState,
          o.fulfillmentEligible ? 'yes' : 'no',
          o.nextAction,
          o.fulfillmentStatus,
          o.shipment?.status ?? '',
          o.shipment?.awbCode ?? '',
          o.channel,
          o.warehouseId,
          o.customerName,
          o.customerEmail,
          o.customerPhone ?? '',
          o.itemCount,
          o.unitCount,
          o.codFee,
          o.totalAmount,
          o.currency,
        ]
          .map(escape)
          .join(',');
      }),
    ];
    return { csv: lines.join('\n'), count: rows.length, truncated: !input.orderIds?.length && rows.length >= EXPORT_MAX };
  }
}
