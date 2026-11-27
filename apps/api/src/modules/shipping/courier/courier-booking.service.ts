import { BadRequestException, ConflictException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { OrdersRepository } from '../../orders/orders.repository';
import { OrderEngineService } from '../../orders/order-engine/order-engine.service';
import { FulfillmentGuardService } from '../../orders/fulfillment/fulfillment-guard.service';
import { ShippingRepository } from '../shipping.repository';
import { ShippingService } from '../shipping.service';
import { paymentBlockReason } from '../shipment-payment';
import { CourierRepository, isUniqueViolation, type CourierShipmentRow } from './courier.repository';
import { CourierProviderRegistry } from './courier-provider.registry';
import { CourierDocumentService } from './courier-document.service';
import { MANUAL_PROVIDER } from './manual-provider';
import { CourierRateService, SHIPPABLE_ORDER_STATUSES } from './courier-rate.service';
import { mapShiprocketCourierStatus, type CourierStatus } from './courier-status';
import { applyEligibility, resolveCodAmount } from './rate-comparison';
import {
  OutcomeUncertainError,
  ProviderRejectedError,
  type ShipmentInput,
  type ShippingRate,
} from './provider.types';
import type { LabelPreference } from './amazon/amazon-mapper';

export interface BookDto {
  quoteId: string;
  /** The price the admin saw. A mismatch with the stored quote aborts the booking. */
  expectedTotal: number;
  labelPreference?: LabelPreference;
}

/** A booking claimed longer ago than this with no answer is treated as stuck, not in-flight. */
const IN_FLIGHT_WINDOW_MS = 3 * 60_000;
const CANCELLABLE: CourierStatus[] = ['BOOKED', 'LABEL_GENERATED', 'PICKUP_SCHEDULED'];

const money = (n: number | string | null | undefined) => (n === null || n === undefined ? null : Number(n));

@Injectable()
export class CourierBookingService {
  private readonly logger = new Logger(CourierBookingService.name);

  constructor(
    private readonly orders: OrdersRepository,
    private readonly orderEngine: OrderEngineService,
    private readonly guard: FulfillmentGuardService,
    private readonly legacyRepo: ShippingRepository,
    private readonly legacy: ShippingService,
    private readonly repo: CourierRepository,
    private readonly registry: CourierProviderRegistry,
    private readonly documents: CourierDocumentService,
    private readonly rates: CourierRateService,
  ) {}

  // ─── Booking ────────────────────────────────────────────────────────────────

  async book(orderId: string, dto: BookDto, adminId?: string) {
    const { input, packageHash, order } = await this.rates.buildShipmentInput(orderId);

    // Same business gates as the legacy "Create shipment".
    if (!SHIPPABLE_ORDER_STATUSES.includes(order.status)) {
      throw new BadRequestException(`Cannot book a shipment from status "${order.status}".`);
    }
    const payBlock = paymentBlockReason(order);
    if (payBlock) throw new BadRequestException(payBlock.message);
    await this.guard.assertPaymentSettled(orderId, 'create a shipment');

    const quote = await this.repo.getQuote(dto.quoteId);
    if (!quote || quote.orderId !== orderId) throw new NotFoundException('Quote not found for this order. Fetch rates again.');
    if (quote.bookedAt) throw new ConflictException({ statusCode: 409, code: 'QUOTE_ALREADY_USED', message: 'This quote has already been booked. Fetch fresh rates.' });
    if (quote.packageHash !== packageHash) {
      throw new ConflictException({
        statusCode: 409,
        code: 'STALE_QUOTE_PACKAGE_CHANGED',
        message: 'The package was changed after these rates were fetched. Fetch rates again so the price matches the parcel.',
      });
    }
    const stored = quote.rate as unknown as ShippingRate;
    const rate: ShippingRate = { ...stored, quoteId: quote.id };
    const checked = applyEligibility([rate], input, new Date())[0];
    if (!checked || checked.ineligibleReasons.length) {
      throw new ConflictException({ statusCode: 409, code: 'QUOTE_NOT_BOOKABLE', message: checked?.ineligibleReasons.join(' ') || 'This quote can no longer be booked.' });
    }
    if (Math.abs(Number(quote.totalCharge) - Number(dto.expectedTotal)) > 0.009) {
      throw new ConflictException({
        statusCode: 409,
        code: 'PRICE_MISMATCH',
        message: `The quoted price is ₹${quote.totalCharge}, not ₹${dto.expectedTotal}. Refresh and confirm again.`,
      });
    }
    // The order's payment could have changed since the quote (COD collected, switched to prepaid).
    const cod = resolveCodAmount(order);
    if (Math.abs(Number(quote.codAmount) - cod.codAmount) > 0.009) {
      throw new ConflictException({
        statusCode: 409,
        code: 'COD_MISMATCH',
        message: `COD to collect changed from ₹${quote.codAmount} to ₹${cod.codAmount} since the quote. Fetch rates again.`,
      });
    }

    await this.releaseStaleShiprocketMirror(orderId);
    const provider = this.registry.get(quote.provider);
    const status = await provider.describe();
    if (!status.enabled || !status.configured || (status.requiresVerification && !status.verified)) {
      throw new BadRequestException(`${status.displayName} is not available for booking right now.`);
    }

    if (quote.provider === 'shiprocket') return this.bookShiprocket(orderId, quote.id, rate, input, cod, adminId);
    return this.bookDirect(orderId, quote, rate, input, dto, cod, adminId);
  }

  /** Legacy path: create the Shiprocket order, assign the chosen courier, mirror it for unified reporting. */
  private async bookShiprocket(
    orderId: string,
    quoteId: string,
    rate: ShippingRate,
    input: ShipmentInput,
    cod: { isCod: boolean; codAmount: number },
    adminId?: string,
  ) {
    const claim = await this.claim(orderId, quoteId, 'shiprocket', rate, cod, adminId, input.packages[0], { pincode: input.to.postalCode, state: input.to.state });
    if (claim.replay) return this.getOrderShipping(orderId);

    try {
      await this.legacy.createShipment(orderId, adminId);
    } catch (err) {
      await this.repo.transitionShipmentStatus(claim.row.id, ['BOOKING'], 'FAILED', { uncertainReason: err instanceof Error ? err.message.slice(0, 400) : 'create failed' });
      throw err;
    }
    try {
      await this.legacy.assignAwb(orderId, Number(rate.courierId), adminId);
    } catch (err) {
      // The Shiprocket order exists but has no courier. Keep the claim so a retry cannot double-book,
      // and say exactly what is left to do.
      await this.repo.updateShipment(claim.row.id, { status: 'BOOKING_UNCERTAIN', uncertainReason: `Shiprocket order created but courier assignment failed: ${err instanceof Error ? err.message : String(err)}`.slice(0, 500) });
      throw new ConflictException({
        statusCode: 409,
        code: 'SHIPROCKET_PARTIAL_BOOKING',
        message: 'The Shiprocket order was created but assigning the courier failed. Use "Assign courier" on the order to finish it — do not create the shipment again.',
        cause: err instanceof Error ? err.message : String(err),
      });
    }
    const [sr] = await this.legacyRepo.findByOrder(orderId);
    await this.repo.updateShipment(claim.row.id, {
      status: 'BOOKED',
      providerShipmentId: sr?.shiprocketShipmentId ?? null,
      trackingId: sr?.awbCode ?? null,
      carrierId: rate.courierId,
      carrierName: sr?.courierName ?? rate.courierName,
      confirmedTotal: null,
    });
    await this.repo.markQuoteBooked(quoteId);
    return this.getOrderShipping(orderId);
  }

  /** Direct integrations (Amazon): the full idempotent, label-on-booking flow. */
  private async bookDirect(
    orderId: string,
    quote: NonNullable<Awaited<ReturnType<CourierRepository['getQuote']>>>,
    rate: ShippingRate,
    input: ShipmentInput,
    dto: BookDto,
    cod: { isCod: boolean; codAmount: number },
    adminId?: string,
  ) {
    const providerKey = quote.provider;
    const quoteId = quote.id;
    const provider = this.registry.get(providerKey);
    if (!provider.book) throw new BadRequestException(`${provider.displayName} cannot be booked from here.`);

    const claim = await this.claim(orderId, quoteId, providerKey, rate, cod, adminId, input.packages[0], { pincode: input.to.postalCode, state: input.to.state });
    if (claim.replay) return this.getOrderShipping(orderId);
    const shipment = claim.row;

    const started = Date.now();
    try {
      const out = await provider.book(input, rate, {
        providerRequestRef: quote.providerRequestRef,
        providerRateRef: quote.providerRateRef,
        rawRate: quote.rawRate,
        labelPreference: dto.labelPreference ?? 'ANY',
        idempotencyKey: shipment.idempotencyKey,
      });
      await this.repo.insertAttempt({ shipmentId: shipment.id, outcome: 'success', durationMs: Date.now() - started });

      const row = await this.repo.updateShipment(shipment.id, {
        status: 'BOOKED',
        providerShipmentId: out.providerShipmentId,
        trackingId: out.trackingId,
        carrierId: out.carrierId,
        carrierName: out.carrierName,
        confirmedTotal: out.confirmedTotal === null ? null : out.confirmedTotal.toFixed(2),
      });
      await this.repo.markQuoteBooked(quoteId);

      let labelStored = false;
      for (const doc of out.documents) {
        const ok = await this.documents.store(row, input.orderNumber, doc);
        if (doc.type === 'LABEL') labelStored = labelStored || ok;
      }
      if (labelStored) await this.repo.transitionShipmentStatus(shipment.id, ['BOOKED'], 'LABEL_GENERATED');

      await this.orderEngine.transition({
        orderId,
        toStatus: 'ready_to_ship',
        actorType: 'admin',
        actorId: adminId,
        eventType: 'fulfillment',
        notes: `${provider.displayName} booked — tracking ${out.trackingId ?? 'pending'} (₹${out.confirmedTotal ?? rate.totalCharge})`,
        metadata: { provider: providerKey, trackingId: out.trackingId, shipmentId: out.providerShipmentId, quoteId },
        force: true,
      });

      this.logger.log(`COURIER_BOOKED order=${orderId} provider=${providerKey} shipment=${shipment.id} tracking=${out.trackingId} labelStored=${labelStored}`);
      const labelProblem = (out.raw as { labelProblem?: string })?.labelProblem;
      return {
        ...(await this.getOrderShipping(orderId)),
        warnings: [
          ...(labelStored ? [] : [labelProblem ?? 'The booking succeeded but the label could not be stored yet. Open the label — it will be re-fetched from the courier; do not book again.']),
        ],
      };
    } catch (err) {
      const duration = Date.now() - started;
      if (err instanceof OutcomeUncertainError) {
        await this.repo.insertAttempt({ shipmentId: shipment.id, outcome: 'uncertain', message: err.message.slice(0, 500), durationMs: duration });
        await this.repo.updateShipment(shipment.id, { status: 'BOOKING_UNCERTAIN', uncertainReason: err.message.slice(0, 500) });
        this.logger.error(`COURIER_BOOKING_UNCERTAIN order=${orderId} provider=${providerKey} shipment=${shipment.id} reason=${err.message}`);
        throw new ConflictException({
          statusCode: 409,
          code: 'BOOKING_OUTCOME_UNCERTAIN',
          message: `${err.message} Do NOT book again yet — check ${provider.displayName} for a shipment on this order, then resolve it from the order's shipping panel.`,
        });
      }
      const rejected = err instanceof ProviderRejectedError ? err : null;
      await this.repo.insertAttempt({
        shipmentId: shipment.id,
        outcome: 'rejected',
        errorCode: rejected?.code ?? 'UNKNOWN',
        message: (err instanceof Error ? err.message : String(err)).slice(0, 500),
        durationMs: duration,
      });
      // A definite rejection created nothing, so free the order's booking slot.
      await this.repo.transitionShipmentStatus(shipment.id, ['BOOKING'], 'FAILED');
      this.logger.warn(`COURIER_BOOKING_REJECTED order=${orderId} provider=${providerKey} code=${rejected?.code ?? 'UNKNOWN'}`);
      if (rejected) {
        throw new BadRequestException({
          statusCode: 400,
          code: rejected.code === 'TOKEN_EXPIRED' ? 'QUOTE_EXPIRED' : rejected.code,
          message:
            rejected.code === 'TOKEN_EXPIRED'
              ? 'Amazon says this quote has expired (quotes last 10 minutes). Fetch rates again.'
              : rejected.message,
          meta: { retryable: rejected.retryable },
        });
      }
      throw err;
    }
  }

  /**
   * Claims the order's single booking slot. The idempotency key makes a double
   * click, a retry after a crash or two admins racing all land on the same row:
   * exactly one caller gets `replay: false` and is allowed to call the courier.
   */
  private async claim(
    orderId: string,
    quoteId: string,
    provider: string,
    rate: ShippingRate,
    cod: { isCod: boolean; codAmount: number },
    adminId: string | undefined,
    pkg: unknown,
    dest: { pincode: string; state: string },
  ): Promise<{ row: CourierShipmentRow; replay: boolean }> {
    const idempotencyKey = `${orderId}:${quoteId}`;
    try {
      const row = (await this.repo.insertShipment({
        orderId,
        provider,
        quoteId,
        idempotencyKey,
        status: 'BOOKING',
        packageSnapshot: pkg as never,
        chargeableSnapshot: rate.chargeable as never,
        paymentMode: cod.isCod ? 'COD' : 'PREPAID',
        destinationPincode: dest.pincode,
        destinationState: dest.state,
        codAmount: cod.codAmount.toFixed(2),
        quotedTotal: rate.totalCharge.toFixed(2),
        carrierId: rate.courierId,
        carrierName: rate.courierName,
        serviceName: rate.serviceName,
        bookedBy: adminId ?? null,
      }))[0];
      if (!row) throw new Error('Booking claim was not stored.');
      return { row, replay: false };
    } catch (err) {
      if (!isUniqueViolation(err)) throw err;
      const same = await this.repo.getShipmentByKey(idempotencyKey);
      if (same) {
        if (same.status === 'FAILED' || same.status === 'CANCELLED') {
          throw new ConflictException({ statusCode: 409, code: 'QUOTE_ALREADY_USED', message: 'This quote was already used for a booking that did not complete. Fetch fresh rates and book again.' });
        }
        if (same.status === 'BOOKING' && Date.now() - same.createdAt.getTime() < IN_FLIGHT_WINDOW_MS) {
          throw new ConflictException({ statusCode: 409, code: 'BOOKING_IN_PROGRESS', message: 'This booking is already being processed. Wait a moment, then refresh.' });
        }
        if (same.status === 'BOOKING' || same.status === 'BOOKING_UNCERTAIN') {
          throw new ConflictException({ statusCode: 409, code: 'BOOKING_OUTCOME_UNCERTAIN', message: 'A previous attempt for this quote may have reached the courier. Resolve it before booking again.' });
        }
        return { row: same, replay: true };
      }
      const active = await this.repo.getActiveShipmentForOrder(orderId);
      throw new ConflictException({
        statusCode: 409,
        code: 'ORDER_ALREADY_BOOKED',
        message: `This order already has an active ${active?.provider ?? 'courier'} booking (${active?.status ?? 'in progress'}). Cancel it before booking another.`,
      });
    }
  }

  /** A Shiprocket mirror whose legacy shipment was cancelled in the dashboard must not block a new booking. */
  private async releaseStaleShiprocketMirror(orderId: string) {
    const active = await this.repo.getActiveShipmentForOrder(orderId);
    if (!active || active.provider !== 'shiprocket') return;
    const [sr] = await this.legacyRepo.findByOrder(orderId);
    const live = sr ? mapShiprocketCourierStatus(sr.status) : null;
    if (live === 'CANCELLED' || !sr || sr.status === 'create_failed') {
      await this.repo.updateShipment(active.id, { status: 'CANCELLED', cancelledAt: new Date(), cancelReason: 'Shiprocket shipment was cancelled or removed' });
    }
  }

  // ─── Cancel / resolve ───────────────────────────────────────────────────────

  async cancel(shipmentId: string, reason: string, adminId?: string) {
    if ((reason ?? '').trim().length < 3) throw new BadRequestException('Give a reason for the cancellation (at least 3 characters).');
    const shipment = await this.repo.getShipment(shipmentId);
    if (!shipment) throw new NotFoundException('Shipment not found');
    if (shipment.provider === MANUAL_PROVIDER) {
      throw new BadRequestException('A manual booking is cancelled from the order’s Shipping card (“Cancel booking”).');
    }
    const provider = this.registry.get(shipment.provider);
    if (!provider.capabilities.cancel || !provider.cancel) {
      throw new BadRequestException(
        `${provider.displayName} shipments cannot be cancelled from here. Cancel it in the ${provider.displayName} dashboard; the order will pick the change up automatically.`,
      );
    }
    if (!CANCELLABLE.includes(shipment.status as CourierStatus)) {
      throw new ConflictException(`A shipment that is ${shipment.status} can no longer be cancelled here.`);
    }
    if (!shipment.providerShipmentId) throw new BadRequestException('This shipment has no courier reference to cancel.');

    // Claim the transition first so two concurrent cancels cannot both reach the courier.
    const previousStatus = shipment.status;
    const claimed = await this.repo.transitionShipmentStatus(shipmentId, CANCELLABLE, 'BOOKING', {});
    if (!claimed) throw new ConflictException('This shipment changed while cancelling. Refresh and try again.');
    try {
      await provider.cancel({ providerShipmentId: shipment.providerShipmentId });
    } catch (err) {
      await this.repo.transitionShipmentStatus(shipmentId, ['BOOKING'], previousStatus);
      if (err instanceof OutcomeUncertainError) {
        await this.repo.updateShipment(shipmentId, { status: 'BOOKING_UNCERTAIN', uncertainReason: `Cancel outcome unknown: ${err.message}`.slice(0, 500) });
        throw new ConflictException({ statusCode: 409, code: 'CANCEL_OUTCOME_UNCERTAIN', message: `${err.message} Check ${provider.displayName} before retrying.` });
      }
      throw new BadRequestException(err instanceof Error ? err.message : 'Cancellation failed.');
    }
    await this.repo.updateShipment(shipmentId, { status: 'CANCELLED', cancelledAt: new Date(), cancelReason: reason.trim() });
    const [order] = await this.orders.findById(shipment.orderId);
    await this.orderEngine.appendNote(
      shipment.orderId,
      `${provider.displayName} booking cancelled (tracking ${shipment.trackingId ?? 'n/a'}). Reason: ${reason.trim()}. The package can be corrected and the order booked again.`,
      adminId,
      'admin',
      { shipmentId, provider: shipment.provider },
    );
    this.logger.log(`COURIER_CANCELLED order=${order?.orderNumber} shipment=${shipmentId} by=${adminId}`);
    return this.getOrderShipping(shipment.orderId);
  }

  /**
   * An uncertain booking cannot be queried at Amazon (the v2 API has no
   * "find shipment by client reference" call), so a human checks Amazon and
   * tells us what they found.
   */
  async resolveUncertain(
    shipmentId: string,
    dto: { action: 'RELEASE' | 'ATTACH'; reason: string; providerShipmentId?: string; trackingId?: string },
    adminId?: string,
  ) {
    const shipment = await this.repo.getShipment(shipmentId);
    if (!shipment) throw new NotFoundException('Shipment not found');
    if (shipment.status !== 'BOOKING_UNCERTAIN') throw new ConflictException('Only an uncertain booking can be resolved this way.');
    if ((dto.reason ?? '').trim().length < 5) throw new BadRequestException('Say what you checked (at least 5 characters).');

    if (dto.action === 'RELEASE') {
      await this.repo.updateShipment(shipmentId, { status: 'FAILED', uncertainReason: `${shipment.uncertainReason ?? ''} | Released by admin: ${dto.reason.trim()}`.slice(0, 700) });
      await this.orderEngine.appendNote(shipment.orderId, `Uncertain ${shipment.provider} booking released — confirmed not created. ${dto.reason.trim()}`, adminId, 'admin', { shipmentId });
    } else {
      if (!dto.providerShipmentId?.trim()) throw new BadRequestException('Enter the shipment id shown in Amazon.');
      await this.repo.updateShipment(shipmentId, {
        status: 'BOOKED',
        providerShipmentId: dto.providerShipmentId.trim(),
        trackingId: dto.trackingId?.trim() || shipment.trackingId,
        uncertainReason: `${shipment.uncertainReason ?? ''} | Attached by admin: ${dto.reason.trim()}`.slice(0, 700),
      });
      await this.orderEngine.appendNote(shipment.orderId, `Uncertain ${shipment.provider} booking confirmed (shipment ${dto.providerShipmentId.trim()}). ${dto.reason.trim()}`, adminId, 'admin', { shipmentId });
    }
    return this.getOrderShipping(shipment.orderId);
  }

  // ─── Read model ─────────────────────────────────────────────────────────────

  /** One view of an order's shipping across providers, including legacy Shiprocket-only orders. */
  async getOrderShipping(orderId: string) {
    const list = await this.repo.listShipmentsForOrder(orderId);
    const active = list.find((s) => s.status !== 'CANCELLED' && s.status !== 'FAILED') ?? null;
    const [legacy] = await this.legacyRepo.findByOrder(orderId);
    const legacyBooked = Boolean(legacy?.shiprocketShipmentId);

    let view: Record<string, unknown> | null = null;
    if (active) {
      const [docs, events, attempts] = await Promise.all([
        this.repo.listDocuments(active.id),
        this.repo.listTrackingEvents(active.id),
        this.repo.listAttempts(active.id),
      ]);
      const isMirror = active.provider === 'shiprocket';
      const liveStatus = isMirror && legacy ? (mapShiprocketCourierStatus(legacy.status) ?? (active.status as CourierStatus)) : (active.status as CourierStatus);
      view = {
        id: active.id,
        provider: active.provider,
        status: liveStatus,
        trackingId: isMirror ? (legacy?.awbCode ?? active.trackingId) : active.trackingId,
        carrierName: active.carrierName,
        serviceName: active.serviceName,
        providerShipmentId: active.providerShipmentId,
        paymentMode: active.paymentMode,
        codAmount: money(active.codAmount),
        quotedTotal: money(active.quotedTotal),
        confirmedTotal: money(active.confirmedTotal),
        invoicedTotal: money(active.invoicedTotal),
        package: active.packageSnapshot,
        chargeable: active.chargeableSnapshot,
        uncertainReason: active.uncertainReason,
        labelAvailable: isMirror ? Boolean(legacy?.labelUrl) : docs.some((d) => d.type === 'LABEL'),
        labelUrl: isMirror ? (legacy?.labelUrl ?? null) : null,
        trackingUrl: isMirror ? (legacy?.trackingUrl ?? null) : null,
        documents: docs.map((d) => ({ id: d.id, type: d.type, format: d.format, sizeBytes: d.sizeBytes })),
        events: events.map((e) => ({ code: e.providerCode, status: e.normalizedStatus, description: e.description, location: e.location, at: e.occurredAt })),
        attempts: attempts.map((a) => ({ outcome: a.outcome, message: a.message, at: a.createdAt })),
        cancellable: !isMirror && active.provider !== MANUAL_PROVIDER && CANCELLABLE.includes(active.status as CourierStatus),
        bookedAt: active.createdAt,
        lastTrackedAt: active.lastTrackedAt,
        trackingSyncError: active.trackingSyncError,
      };
    }

    return {
      orderId,
      active: view,
      /** A Shiprocket booking made before this panel existed (or from the legacy buttons). */
      legacyShiprocket: legacyBooked && !active ? { awbCode: legacy?.awbCode, status: legacy?.status, courierName: legacy?.courierName, labelUrl: legacy?.labelUrl, trackingUrl: legacy?.trackingUrl } : null,
      history: list
        .filter((s) => s.status === 'CANCELLED' || s.status === 'FAILED')
        .map((s) => ({ id: s.id, provider: s.provider, status: s.status, trackingId: s.trackingId, cancelReason: s.cancelReason, at: s.updatedAt })),
    };
  }
}
