import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { CorrectManualShipmentInput, RecordManualEventInput } from '@repo/types';
import { ADMIN_LABELS, CORRECTION_REASON_MIN, isManualShipmentStatus, type ManualShipmentStatus } from '@repo/types';
import { OrdersRepository } from '../../orders/orders.repository';
import { OrderEngineService } from '../../orders/order-engine/order-engine.service';
import { MANUAL_PROVIDER } from '../courier/manual-provider';
import { runIdempotent } from './idempotency';
import {
  CORRECTION_CODE,
  latestCorrectable,
  planEvents,
  statusFromHistory,
  undoBlocker,
  type NotificationKind,
  type StoredEvent,
} from './manual-shipment.core';
import { ManualShipmentEffects } from './manual-shipment.effects';
import { ManualShipmentRepository, type ShipmentRow } from './manual-shipment.repository';
import { ManualShippingFlag } from './manual-shipping.flag';
import { CORRECTION_SOURCE, forceOrderTo, stale, writeEvents, type WriterDeps } from './manual-shipment.writer';
import type { Actor } from './manual-shipment.service';

/**
 * Status updates on a manual booking, plus the only two ways to take one back:
 *
 *  - Undo: the admin who recorded the latest update, within 10 minutes.
 *  - Correction: super admin (orders:shipment_correct), any time, with a reason.
 *
 * Both append a CORRECTION event pointing at the voided one and recompute the
 * shipment and order status. Tracking events and history rows are never deleted.
 */
@Injectable()
export class ManualShipmentEventsService {
  private readonly logger = new Logger(ManualShipmentEventsService.name);

  constructor(
    private readonly repo: ManualShipmentRepository,
    private readonly flag: ManualShippingFlag,
    private readonly orders: OrdersRepository,
    private readonly engine: OrderEngineService,
    private readonly effects: ManualShipmentEffects,
  ) {}

  private get writer(): WriterDeps {
    return { repo: this.repo, orders: this.orders, engine: this.engine };
  }

  async record(orderId: string, dto: RecordManualEventInput, actor: Actor, key: string) {
    await this.flag.assertEnabled();
    const route = `POST /admin/orders/${orderId}/manual-shipment/events`;
    const shipment = await this.liveManual(orderId);
    return this.recordOn(shipment, dto, actor, key, route);
  }

  /** Shared by the order page, scan mode and bulk actions: one validation, one idempotency rule. */
  async recordOn(shipment: ShipmentRow, dto: RecordManualEventInput, actor: Actor, key: string, route: string) {
    const orderId = shipment.orderId;
    const details = await this.repo.details(shipment.id);
    let written: Awaited<ReturnType<typeof writeEvents>> = [];
    const result = await runIdempotent(this.repo.db, { adminId: actor.adminId, key, route, body: dto }, async (tx) => {
      const [order] = await this.orders.findById(orderId, tx);
      if (!order) throw new NotFoundException('Order not found');
      const fresh = await this.repo.liveShipmentForOrder(orderId, tx);
      if (!fresh || fresh.id !== shipment.id || fresh.status !== dto.expectedShipmentStatus) throw stale();
      if (!isManualShipmentStatus(fresh.status)) throw new ConflictException('This shipment is not a manual booking.');
      const events = await this.repo.events(shipment.id, tx);
      const last = events.filter((e) => e.providerCode !== CORRECTION_CODE).at(-1);
      const plan = planEvents(
        fresh.status,
        last?.occurredAt ?? details?.bookedAt ?? null,
        [{ ...dto, status: dto.status as ManualShipmentStatus, occurredAt: new Date(dto.occurredAt) }],
        new Date(),
        (await this.repo.lastNotifiedKind(shipment.id, tx)) as NotificationKind | null,
      );
      if (!plan.ok) throw new BadRequestException({ code: plan.code, message: plan.message });
      written = await writeEvents(
        this.writer,
        { tx, adminId: actor.adminId, requestKey: key, partnerName: fresh.carrierName ?? 'Courier', trackingUrl: details?.trackingUrl ?? null, orderNumber: order.orderNumber },
        fresh,
        plan.events,
      );
      return { shipmentId: shipment.id, eventIds: written.map((w) => w.eventId) };
    });
    if (!result.replay) {
      this.logger.log(`MANUAL_SHIPMENT_EVENT order=${orderId} shipment=${shipment.id} admin=${actor.adminId} status=${dto.status}`);
      await this.effects.afterCommit({ orderId, shipmentId: shipment.id, written, partner: shipment.carrierName ?? 'Courier', awb: shipment.trackingId, adminId: actor.adminId });
    }
    return { replayed: result.replay, warnings: [] as string[] };
  }

  async undo(orderId: string, eventId: string, actor: Actor, key: string) {
    await this.flag.assertEnabled();
    return this.voidEvent(orderId, eventId, actor, key, 'undo', null);
  }

  async correct(orderId: string, dto: CorrectManualShipmentInput, actor: Actor, key: string) {
    await this.flag.assertEnabled();
    if (!actor.canCorrect) throw new ForbiddenException('Only a super admin can correct shipment history.');
    if ((dto.reason ?? '').trim().length < CORRECTION_REASON_MIN) {
      throw new BadRequestException(`Give a reason of at least ${CORRECTION_REASON_MIN} characters.`);
    }
    return this.voidEvent(orderId, dto.eventId, actor, key, 'correction', dto.reason.trim());
  }

  private async voidEvent(orderId: string, eventId: string, actor: Actor, key: string, kind: 'undo' | 'correction', reason: string | null) {
    const route = `POST /admin/orders/${orderId}/manual-shipment/${kind}/${eventId}`;
    const shipment = await this.liveManual(orderId);
    const result = await runIdempotent(this.repo.db, { adminId: actor.adminId, key, route, body: { eventId, reason } }, async (tx) => {
      const events = (await this.repo.events(shipment.id, tx)) as StoredEvent[];
      const target = latestCorrectable(events);
      const event = events.find((e) => e.id === eventId) ?? null;
      if (kind === 'undo') {
        const blocker = undoBlocker(event, target, actor.adminId, new Date());
        if (blocker) throw new ConflictException(blocker);
      } else if (!event || !target || event.id !== target.id) {
        throw new ConflictException({ code: 'CORRECT_LATEST_FIRST', message: 'Correct the latest update first; earlier ones follow in turn.' });
      }
      const now = new Date();
      const correction = await this.repo.insertEvent(
        {
          shipmentId: shipment.id,
          providerCode: CORRECTION_CODE,
          normalizedStatus: null,
          description: null,
          location: null,
          occurredAt: now,
          dedupeKey: `${kind}:${eventId}`,
          rawPayload: { source: 'manual', kind, correctsEventId: eventId, reason: reason ?? undefined, adminId: actor.adminId },
        },
        tx,
      );
      const restored = statusFromHistory([...events, correction as StoredEvent]);
      const voidedStatus = String(event!.normalizedStatus);
      const moved = await this.repo.casShipment(
        shipment.id,
        shipment.status,
        { status: restored, deliveredAt: restored === 'DELIVERED' ? shipment.deliveredAt : null },
        tx,
      );
      if (!moved) throw stale();
      const order = await forceOrderTo(this.writer, { tx, adminId: actor.adminId }, orderId, restored, {
        notes: `${kind === 'undo' ? 'Undid' : 'Corrected'} “${ADMIN_LABELS[voidedStatus as ManualShipmentStatus] ?? voidedStatus}”; shipment is ${ADMIN_LABELS[restored]} again.${reason ? ` Reason: ${reason}` : ''}`,
        metadata: { source: CORRECTION_SOURCE, shipmentId: shipment.id, eventId: correction.id, correctsEventId: eventId, kind },
      });
      if (!order) {
        await this.engine.appendNote(
          orderId,
          `${kind === 'undo' ? 'Undid' : 'Corrected'} shipment update “${voidedStatus}”.${reason ? ` Reason: ${reason}` : ''}`,
          actor.adminId,
          'admin',
          { source: CORRECTION_SOURCE, shipmentId: shipment.id, eventId: correction.id, correctsEventId: eventId, kind },
          tx,
        );
      }
      return { shipmentId: shipment.id, correctionId: correction.id, restored };
    }).catch((err) => {
      // The dedupe key `${kind}:${eventId}` makes a second undo of the same event a no-op conflict.
      const e = err as { code?: string; cause?: { code?: string } };
      if (e?.code === '23505' || e?.cause?.code === '23505') {
        throw new ConflictException({ code: 'ALREADY_CORRECTED', message: 'This update was already taken back. Refresh.' });
      }
      throw err;
    });
    if (!result.replay) {
      this.logger.log(`MANUAL_SHIPMENT_${kind.toUpperCase()} order=${orderId} shipment=${shipment.id} admin=${actor.adminId} voided=${eventId}`);
    }
    return { replayed: result.replay, warnings: [] as string[] };
  }

  private async liveManual(orderId: string) {
    const live = await this.repo.liveShipmentForOrder(orderId);
    if (!live || live.provider !== MANUAL_PROVIDER) throw new NotFoundException('This order has no live manual booking.');
    return live;
  }
}
