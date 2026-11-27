import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { BookManualShipmentInput, CancelManualBookingInput, EditManualBookingInput, ManualPartner } from '@repo/types';
import { awbHintWarning, buildTrackingUrl, isHttpsUrl, isValidAwb, normalizeAwb, type ManualShipmentStatus } from '@repo/types';
import { OrdersRepository } from '../../orders/orders.repository';
import { OrderEngineService } from '../../orders/order-engine/order-engine.service';
import { FulfillmentGuardService } from '../../orders/fulfillment/fulfillment-guard.service';
import { assessFulfillment, QUEUE_STATUSES } from '../../orders/fulfillment/order-fulfillment-policy';
import { PackingService } from '../../fulfillment/packing/packing.service';
import { resolveCodAmount } from '../courier/rate-comparison';
import { MANUAL_PROVIDER } from '../courier/manual-provider';
import { isUniqueOn, peekIdempotent, runIdempotent } from './idempotency';
import { planEvents, type EventDraft, type NotificationKind } from './manual-shipment.core';
import { ManualShipmentEffects } from './manual-shipment.effects';
import { ManualShipmentRepository } from './manual-shipment.repository';
import { ManualPartnersService } from './manual-partners.service';
import { ManualShippingFlag } from './manual-shipping.flag';
import { HISTORY_SOURCE, forceOrderTo, stale, writeEvents, type WriterDeps } from './manual-shipment.writer';

export interface Actor {
  adminId: string;
  /** orders:shipment_correct (super admin): edits after pickup, corrections. */
  canCorrect: boolean;
}

const PRE_PACK = new Set(['confirmed', 'processing']);

/**
 * Manual courier bookings: record a booking made by hand on a partner's seller
 * panel, edit it before pickup, and cancel it when it was cancelled on the panel.
 * Status updates, undo and corrections live in ManualShipmentEventsService.
 *
 * Never a registered ShippingProvider (see manual-provider.ts). Never writes
 * payment_status. Eligibility is the one fulfilment rule (assessFulfillment)
 * plus "no active hold".
 */
@Injectable()
export class ManualShipmentService {
  private readonly logger = new Logger(ManualShipmentService.name);

  constructor(
    private readonly repo: ManualShipmentRepository,
    private readonly partners: ManualPartnersService,
    private readonly flag: ManualShippingFlag,
    private readonly orders: OrdersRepository,
    private readonly engine: OrderEngineService,
    private readonly guard: FulfillmentGuardService,
    private readonly packing: PackingService,
    private readonly effects: ManualShipmentEffects,
  ) {}

  private get writer(): WriterDeps {
    return { repo: this.repo, orders: this.orders, engine: this.engine };
  }

  /** The one eligibility rule: paid/confirmed, in the pre-dispatch queue, not on hold. */
  async eligibility(orderId: string): Promise<{ ok: true } | { ok: false; code: string; message: string }> {
    const [order] = await this.orders.findById(orderId);
    if (!order) throw new NotFoundException('Order not found');
    const evidence = await this.guard.evidenceFor(orderId);
    const assessment = assessFulfillment(order, evidence);
    if (!assessment.paymentSettled) {
      return { ok: false, code: assessment.blocker?.code ?? 'PAYMENT_NOT_SETTLED', message: assessment.blocker?.message ?? 'Payment is not settled.' };
    }
    if (!(QUEUE_STATUSES as readonly string[]).includes(order.status) || !assessment.eligible) {
      return { ok: false, code: 'ORDER_NOT_SHIPPABLE', message: `An order that is "${order.status}" cannot be booked.` };
    }
    const hold = await this.repo.activeHold(orderId);
    if (hold) return { ok: false, code: 'ORDER_ON_HOLD', message: `The order is on hold (${hold.reasonCode.replace(/_/g, ' ')}). Release the hold first.` };
    return { ok: true };
  }

  async book(orderId: string, dto: BookManualShipmentInput, actor: Actor, key: string) {
    await this.flag.assertEnabled();
    const route = `POST /admin/orders/${orderId}/manual-shipment`;
    const partner = await this.activePartner(dto.partnerKey);
    const awb = this.awbOrThrow(dto.awb);
    const trackingUrl = this.trackingUrlFor(partner, awb, dto.trackingUrl);
    const warnings = [awbHintWarning(awb, partner.awbHint)].filter((w): w is string => Boolean(w));

    const replayed = await peekIdempotent(this.repo.db, { adminId: actor.adminId, key, route, body: dto });
    if (!replayed) await this.prepare(orderId, dto, actor.adminId, awb);

    let written: Awaited<ReturnType<typeof writeEvents>> = [];
    let shipmentId = '';
    const result = await runIdempotent(this.repo.db, { adminId: actor.adminId, key, route, body: dto }, async (tx) => {
      const [order] = await this.orders.findById(orderId, tx);
      if (!order) throw new NotFoundException('Order not found');
      if (order.status !== 'packed' && order.status !== 'ready_to_ship') {
        throw new ConflictException({ code: 'ORDER_NOT_PACKED', message: `The order is "${order.status}". Finish packing before booking.` });
      }
      if (await this.repo.activeHold(orderId, tx)) throw new ConflictException({ code: 'ORDER_ON_HOLD', message: 'The order is on hold. Release the hold first.' });
      const bookedAt = new Date(dto.bookedAt);
      const drafts: EventDraft[] = (dto.initialEvents ?? []).map((e) => ({
        ...e,
        status: e.status as ManualShipmentStatus,
        occurredAt: new Date(e.occurredAt),
      }));
      const now = new Date();
      const plan = planEvents('BOOKED', bookedAt, drafts, now, null as NotificationKind | null);
      if (!plan.ok) {
        const p = plan as { index: number; code: string; message: string };
        throw new BadRequestException({ code: p.code, message: `Update ${p.index + 1}: ${p.message}` });
      }
      if (bookedAt.getTime() > now.getTime() + 5 * 60_000) throw new BadRequestException({ code: 'EVENT_IN_FUTURE', message: 'The booking time cannot be in the future.' });

      const cod = resolveCodAmount(order);
      const addr = (order.shippingAddress ?? {}) as { pincode?: string; postalCode?: string; state?: string };
      let shipment;
      try {
        shipment = await this.repo.insertShipment(
          {
            orderId,
            provider: MANUAL_PROVIDER,
            idempotencyKey: `manual:${orderId}:${key}`,
            status: 'BOOKED',
            trackingId: awb,
            carrierId: partner.key,
            carrierName: partner.displayName,
            packageSnapshot: ((await this.repo.packageFor(orderId, tx)) ?? { source: 'manual', entered: false }) as never,
            paymentMode: cod.isCod ? 'COD' : 'PREPAID',
            codAmount: cod.codAmount.toFixed(2),
            confirmedTotal: dto.costPaid === undefined ? null : dto.costPaid.toFixed(2),
            destinationPincode: addr.pincode ?? addr.postalCode ?? null,
            destinationState: addr.state ?? null,
            lastTrackedAt: bookedAt,
            bookedBy: actor.adminId,
          },
          tx,
        );
      } catch (err) {
        if (isUniqueOn(err, 'uq_courier_shipments_active_order')) {
          throw new ConflictException({ code: 'ORDER_ALREADY_BOOKED', message: 'This order already has a live courier booking. Cancel it before booking another.' });
        }
        if (isUniqueOn(err, 'uq_courier_shipments_manual_live_awb')) throw this.awbInUse(null);
        throw err;
      }
      shipmentId = shipment.id;
      await this.repo.insertDetails(
        {
          shipmentId: shipment.id,
          partnerKey: partner.key,
          trackingUrl,
          bookedAt,
          expectedDeliveryOn: dto.expectedDeliveryOn ?? null,
          expectedPickupOn: dto.expectedPickupOn ?? null,
          partnerReference: dto.partnerReference ?? null,
          internalNote: dto.internalNote ?? null,
          createdBy: actor.adminId,
          updatedBy: actor.adminId,
        },
        tx,
      );
      const ctx = { tx, adminId: actor.adminId, requestKey: key, partnerName: partner.displayName, trackingUrl, orderNumber: order.orderNumber };
      // The booking event itself: the shipment row starts BOOKED, so it is recorded against a BOOKED → BOOKED compare.
      const bookingEvent = { status: 'BOOKED' as const, occurredAt: bookedAt, from: 'BOOKED' as const, statusChanges: false, customerMessage: 'Your order is packed and a courier has been booked.', notify: null, internalNote: dto.internalNote };
      written = await writeEvents(this.writer, ctx, shipment, [bookingEvent]);
      const refreshed = { ...shipment, status: 'BOOKED' };
      written = [...written, ...(await writeEvents(this.writer, ctx, refreshed, plan.events, 1))];
      return { shipmentId: shipment.id, eventIds: written.map((w) => w.eventId) };
    });

    if (!result.replay) {
      this.logger.log(`MANUAL_SHIPMENT_BOOKED order=${orderId} shipment=${shipmentId} admin=${actor.adminId} partner=${partner.key} events=${written.length}`);
      await this.effects.afterCommit({ orderId, shipmentId, written, partner: partner.displayName, awb, adminId: actor.adminId });
    }
    return { replayed: result.replay, warnings };
  }

  /** Booking edits: before pickup with orders:manual_ship; after pickup only with orders:shipment_correct and a reason. */
  async edit(orderId: string, dto: EditManualBookingInput, actor: Actor, key: string) {
    await this.flag.assertEnabled();
    const route = `PATCH /admin/orders/${orderId}/manual-shipment`;
    const shipment = await this.liveManual(orderId);
    if (shipment.status !== 'BOOKED') {
      if (!actor.canCorrect) throw new ForbiddenException('After pickup only a super admin can edit the booking (as a correction).');
      if ((dto.reason ?? '').trim().length < 10) throw new BadRequestException('Give a reason of at least 10 characters for editing a booking after pickup.');
    }
    const partner = dto.partnerKey ? await this.activePartner(dto.partnerKey) : null;
    const awb = dto.awb ? this.awbOrThrow(dto.awb) : null;
    if (awb && awb !== shipment.trackingId) {
      const clash = await this.repo.liveShipmentWithAwb(awb, orderId);
      if (clash) throw this.awbInUse(clash);
    }
    const before = await this.repo.details(shipment.id);
    const result = await runIdempotent(this.repo.db, { adminId: actor.adminId, key, route, body: dto }, async (tx) => {
      const moved = await this.repo.casShipment(
        shipment.id,
        dto.expectedShipmentStatus,
        {
          ...(awb ? { trackingId: awb } : {}),
          ...(partner ? { carrierId: partner.key, carrierName: partner.displayName } : {}),
          ...(dto.costPaid !== undefined ? { confirmedTotal: dto.costPaid === null ? null : dto.costPaid.toFixed(2) } : {}),
        },
        tx,
      ).catch((err) => {
        if (isUniqueOn(err, 'uq_courier_shipments_manual_live_awb')) throw this.awbInUse(null);
        throw err;
      });
      if (!moved) throw stale();
      const trackingUrl =
        dto.trackingUrl !== undefined
          ? dto.trackingUrl
          : awb || partner
            ? this.trackingUrlFor(partner ?? (await this.activePartner(before?.partnerKey ?? 'other')), awb ?? shipment.trackingId ?? '', null)
            : undefined;
      if (trackingUrl && !isHttpsUrl(trackingUrl)) throw new BadRequestException('The tracking link must be an https:// URL.');
      await this.repo.updateDetails(
        shipment.id,
        {
          ...(partner ? { partnerKey: partner.key } : {}),
          ...(trackingUrl !== undefined ? { trackingUrl } : {}),
          ...(dto.bookedAt ? { bookedAt: new Date(dto.bookedAt) } : {}),
          ...(dto.expectedDeliveryOn !== undefined ? { expectedDeliveryOn: dto.expectedDeliveryOn } : {}),
          ...(dto.expectedPickupOn !== undefined ? { expectedPickupOn: dto.expectedPickupOn } : {}),
          ...(dto.partnerReference !== undefined ? { partnerReference: dto.partnerReference } : {}),
          ...(dto.internalNote !== undefined ? { internalNote: dto.internalNote } : {}),
          updatedBy: actor.adminId,
        },
        tx,
      );
      await this.engine.appendNote(
        orderId,
        `Manual booking edited${dto.reason ? `: ${dto.reason.trim()}` : ''}`,
        actor.adminId,
        'admin',
        { source: HISTORY_SOURCE, shipmentId: shipment.id, before: { awb: shipment.trackingId, partner: shipment.carrierName, details: before }, after: dto },
        tx,
      );
      return { shipmentId: shipment.id };
    });
    if (!result.replay) this.logger.log(`MANUAL_SHIPMENT_EDITED order=${orderId} shipment=${shipment.id} admin=${actor.adminId}`);
    return { replayed: result.replay, warnings: [] as string[] };
  }

  /** "Booking cancelled on the partner panel", before pickup only. The order goes back to packed for re-booking. */
  async cancel(orderId: string, dto: CancelManualBookingInput, actor: Actor, key: string) {
    await this.flag.assertEnabled();
    const route = `POST /admin/orders/${orderId}/manual-shipment/cancel`;
    const shipment = await this.liveManual(orderId);
    if (shipment.status !== 'BOOKED') {
      throw new ConflictException({ code: 'ALREADY_PICKED_UP', message: 'Parcel already picked up — mark Return to origin instead.' });
    }
    const result = await runIdempotent(this.repo.db, { adminId: actor.adminId, key, route, body: dto }, async (tx) => {
      const [order] = await this.orders.findById(orderId, tx);
      const now = new Date();
      const written = await writeEvents(
        this.writer,
        { tx, adminId: actor.adminId, requestKey: key, partnerName: shipment.carrierName ?? 'Courier', trackingUrl: null, orderNumber: order?.orderNumber ?? '' },
        shipment,
        [{ status: 'CANCELLED', occurredAt: now, from: 'BOOKED', statusChanges: true, customerMessage: 'Your order is being prepared.', notify: null, internalNote: dto.reason }],
      );
      await this.repo.casShipment(shipment.id, 'CANCELLED', { cancelledAt: now, cancelReason: dto.reason.trim() }, tx);
      // The single ready_to_ship → packed back-edge, reachable only from here.
      await forceOrderTo(this.writer, { tx, adminId: actor.adminId }, orderId, 'CANCELLED', {
        notes: `Manual booking cancelled on ${shipment.carrierName ?? 'the partner panel'} (AWB ${shipment.trackingId ?? 'n/a'}): ${dto.reason.trim()}. Ready to book again.`,
        metadata: { source: HISTORY_SOURCE, shipmentId: shipment.id, eventId: written[0]?.eventId, courierStatus: 'CANCELLED' },
      });
      return { shipmentId: shipment.id, eventIds: written.map((w) => w.eventId) };
    });
    if (!result.replay) this.logger.log(`MANUAL_SHIPMENT_CANCELLED order=${orderId} shipment=${shipment.id} admin=${actor.adminId}`);
    return { replayed: result.replay, warnings: [] as string[] };
  }

  // ─── helpers ────────────────────────────────────────────────────────────────

  /** Eligibility, duplicate AWB and (for an unpacked order) the existing packing flow, before the booking transaction. */
  private async prepare(orderId: string, dto: BookManualShipmentInput, adminId: string, awb: string) {
    const verdict = await this.eligibility(orderId);
    if (!verdict.ok) throw new BadRequestException({ code: verdict.code, message: verdict.message });
    const clash = await this.repo.liveShipmentWithAwb(awb, orderId);
    if (clash) throw this.awbInUse(clash);
    const live = await this.repo.liveShipmentForOrder(orderId);
    if (live) throw new ConflictException({ code: 'ORDER_ALREADY_BOOKED', message: `This order already has a live ${live.provider} booking (${live.status}).` });
    if (await this.repo.hasLegacyShiprocketBooking(orderId)) {
      throw new ConflictException({ code: 'ORDER_ALREADY_BOOKED', message: 'This order already has a Shiprocket shipment. Cancel it in Shiprocket before booking by hand.' });
    }
    const [order] = await this.orders.findById(orderId);
    if (order && PRE_PACK.has(order.status)) {
      if (dto.itemsVerified !== true) {
        throw new ConflictException({ code: 'ITEMS_NOT_VERIFIED', message: 'Check every item into the parcel (step 1) before booking.' });
      }
      // The existing packing flow, with its own payment guard: never bypassed.
      await this.packing.startPacking(orderId, adminId);
      await this.packing.completePacking(orderId, { notes: 'Packed during manual booking', qualityChecked: true }, adminId);
    }
  }

  private async liveManual(orderId: string) {
    const live = await this.repo.liveShipmentForOrder(orderId);
    if (!live || live.provider !== MANUAL_PROVIDER) throw new NotFoundException('This order has no live manual booking.');
    return live;
  }

  private async activePartner(key: string): Promise<ManualPartner> {
    const p = await this.partners.get(key);
    if (!p || !p.active) throw new BadRequestException({ code: 'UNKNOWN_PARTNER', message: 'Choose an active courier partner.' });
    return p;
  }

  private awbOrThrow(raw: string) {
    const awb = normalizeAwb(raw);
    if (!isValidAwb(awb)) throw new BadRequestException({ code: 'INVALID_AWB', message: 'The AWB must be 4–40 letters, digits or hyphens.' });
    return awb;
  }

  private trackingUrlFor(partner: ManualPartner, awb: string, pasted: string | null | undefined) {
    if (pasted) {
      if (!isHttpsUrl(pasted)) throw new BadRequestException('The tracking link must be an https:// URL.');
      return pasted;
    }
    return buildTrackingUrl(partner.trackingUrlTemplate, awb);
  }

  private awbInUse(clash: { orderId: string; orderNumber: string } | null) {
    return new ConflictException({
      code: 'AWB_IN_USE',
      message: clash ? `This AWB is already on order ${clash.orderNumber}.` : 'This AWB is already on another live booking.',
      meta: clash ? { orderId: clash.orderId, orderNumber: clash.orderNumber } : undefined,
    });
  }
}
