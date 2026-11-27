import { ConflictException } from '@nestjs/common';
import { createHash } from 'crypto';
import { ADMIN_LABELS, type ManualShipmentStatus } from '@repo/utils';
import type { DbTransaction } from '@repo/database';
import type { OrdersRepository } from '../../orders/orders.repository';
import type { OrderEngineService } from '../../orders/order-engine/order-engine.service';
import { applyCourierOrderTransition } from '../courier/courier-order-effect';
import { MANUAL_EVENT_CODE_PREFIX, orderTargetFor, type PlannedEvent } from './manual-shipment.core';
import type { ManualShipmentRepository, ShipmentRow } from './manual-shipment.repository';

/**
 * The transactional half of every manual-shipment write. Each step runs on the
 * caller's transaction: shipment compare-and-set, the immutable tracking event,
 * the order move (ladder-guarded, forced, exactly as courier tracking does), the
 * audit history row and the notification outbox row commit together or not at all.
 */
export const STALE_MESSAGE = 'This order was updated by someone else a moment ago. Refresh and try again.';
export const HISTORY_SOURCE = 'manual_courier';
export const CORRECTION_SOURCE = 'manual_courier_correction';

export interface WriterDeps {
  repo: ManualShipmentRepository;
  orders: Pick<OrdersRepository, 'findById' | 'markItemsShipped'>;
  engine: Pick<OrderEngineService, 'transition'>;
}

export interface WriteContext {
  tx: DbTransaction;
  adminId: string;
  /** Idempotency key of the request: makes every event's dedupe key deterministic. */
  requestKey: string;
  partnerName: string;
  trackingUrl: string | null;
  orderNumber: string;
}

export interface WrittenEvent {
  eventId: string;
  status: ManualShipmentStatus;
  outboxId: string | null;
  orderMoved: { from: string; to: string } | null;
}

export const stale = () => new ConflictException({ code: 'STALE_SHIPMENT', message: STALE_MESSAGE });

const dedupe = (shipmentId: string, key: string, i: number) =>
  createHash('sha256').update(`manual:${shipmentId}:${key}:${i}`).digest('hex').slice(0, 64);

/** Records planned events in order against `shipment`, whose status the caller already compared. */
export async function writeEvents(
  deps: WriterDeps,
  ctx: WriteContext,
  shipment: ShipmentRow,
  planned: PlannedEvent[],
  startIndex = 0,
): Promise<WrittenEvent[]> {
  const out: WrittenEvent[] = [];
  let current = shipment.status;
  for (let i = 0; i < planned.length; i++) {
    const ev = planned[i]!;
    const row = await deps.repo.insertEvent(
      {
        shipmentId: shipment.id,
        providerCode: `${MANUAL_EVENT_CODE_PREFIX}${ev.status}`,
        normalizedStatus: ev.status,
        description: ev.customerMessage,
        location: ev.location?.trim() || null,
        occurredAt: ev.occurredAt,
        dedupeKey: dedupe(shipment.id, ctx.requestKey, startIndex + i),
        rawPayload: {
          source: 'manual',
          adminId: ctx.adminId,
          customerMessage: ev.customerMessage,
          internalNote: ev.internalNote?.trim() || undefined,
          ndrReason: ev.ndrReason ?? undefined,
          notify: Boolean(ev.notify),
        },
      },
      ctx.tx,
    );
    const moved = await deps.repo.casShipment(
      shipment.id,
      current,
      {
        status: ev.status,
        lastTrackedAt: ev.occurredAt,
        trackingSyncError: null,
        ...(ev.status === 'DELIVERED' ? { deliveredAt: ev.occurredAt } : {}),
      },
      ctx.tx,
    );
    if (!moved) throw stale();
    current = ev.status;

    const orderMoved = await moveOrder(deps, ctx, shipment.orderId, ev.status, {
      notes: `${ctx.partnerName} — ${ADMIN_LABELS[ev.status]}${shipment.trackingId ? ` (AWB ${shipment.trackingId})` : ''}`,
      metadata: { source: HISTORY_SOURCE, shipmentId: shipment.id, eventId: row.id, partner: ctx.partnerName, courierStatus: ev.status },
    });

    let outboxId: string | null = null;
    if (ev.notify) {
      outboxId = await deps.repo.enqueueOutbox(
        {
          orderId: shipment.orderId,
          shipmentId: shipment.id,
          eventId: row.id,
          kind: ev.notify,
          dedupeKey: `${shipment.id}:${row.id}`,
          payload: {
            orderNumber: ctx.orderNumber,
            partner: ctx.partnerName,
            awb: shipment.trackingId,
            trackingUrl: ctx.trackingUrl,
            message: ev.customerMessage,
            ndrReason: ev.ndrReason ?? null,
          },
        },
        ctx.tx,
      );
    }
    out.push({ eventId: row.id, status: ev.status, outboxId, orderMoved });
  }
  return out;
}

/**
 * Drives the order for a shipment status through the shared, ladder-guarded
 * helper. A same-step move (in transit after picked up: both "shipped") writes
 * nothing; the customer timeline comes from the shipment events.
 */
export async function moveOrder(
  deps: WriterDeps,
  ctx: Pick<WriteContext, 'tx' | 'adminId'>,
  orderId: string,
  status: ManualShipmentStatus,
  audit: { notes: string; metadata: Record<string, unknown> },
): Promise<{ from: string; to: string } | null> {
  const target = orderTargetFor(status);
  if (!target || status === 'CANCELLED') return null;
  const [order] = await deps.orders.findById(orderId, ctx.tx);
  if (!order || order.status === target.orderStatus) return null;
  const r = await applyCourierOrderTransition(deps, {
    orderId,
    target,
    shipItems: true,
    actorType: 'admin',
    actorId: ctx.adminId,
    notes: audit.notes,
    metadata: audit.metadata,
    tx: ctx.tx,
  });
  return r.applied ? { from: r.fromStatus ?? order.status, to: target.orderStatus } : null;
}

/** Statuses an undo/correction may move the order between (never closed or returned orders). */
const RECOMPUTABLE_ORDER = new Set(['packed', 'ready_to_ship', 'shipped', 'out_for_delivery', 'delivered']);

/**
 * Puts the order where a recomputed shipment status says it should be — the
 * one place an order may move backwards, used only by undo and correction.
 */
export async function forceOrderTo(
  deps: WriterDeps,
  ctx: Pick<WriteContext, 'tx' | 'adminId'>,
  orderId: string,
  status: ManualShipmentStatus,
  audit: { notes: string; metadata: Record<string, unknown> },
): Promise<{ from: string; to: string } | null> {
  const target = orderTargetFor(status);
  if (!target) return null;
  const [order] = await deps.orders.findById(orderId, ctx.tx);
  if (!order || order.status === target.orderStatus || !RECOMPUTABLE_ORDER.has(order.status)) return null;
  await deps.engine.transition({
    orderId,
    toStatus: target.orderStatus,
    fulfillmentStatus: target.fulfillmentStatus,
    actorType: 'admin',
    actorId: ctx.adminId,
    eventType: 'fulfillment',
    notes: audit.notes,
    metadata: audit.metadata,
    force: true,
    tx: ctx.tx,
  });
  return { from: order.status, to: target.orderStatus };
}
