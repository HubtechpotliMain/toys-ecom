import { Injectable } from '@nestjs/common';
import type { CustomerShipment, CustomerShipmentEvent, CustomerTracking } from '@repo/types';
import { CUSTOMER_LABELS, customerLabel, customerProgress, isManualShipmentStatus } from '@repo/types';
import { SettingsService } from '../../settings/settings.service';
import { ShippingRepository } from '../shipping.repository';
import { mapShiprocketCourierStatus } from '../courier/courier-status';
import { MANUAL_PROVIDER } from '../courier/manual-provider';
import { effectiveEvents, payloadOf, type StoredEvent } from './manual-shipment.core';
import { ManualShipmentRepository } from './manual-shipment.repository';
import { ManualShippingFlag } from './manual-shipping.flag';

const LIVE_STEPS = new Set(['PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'NDR', 'DELIVERY_FAILED', 'RTO_INITIATED', 'RTO_IN_TRANSIT', 'BOOKED']);
const DEFAULT_SUPPORT = { phoneDisplay: '+91 99114 75599', phoneTel: '+919911475599' };

/** The status label a customer sees for a normalized courier status. */
function labelFor(status: string, ndrReason?: string | null): string {
  if (isManualShipmentStatus(status)) return customerLabel(status, ndrReason);
  if (status === 'DELIVERY_FAILED') return CUSTOMER_LABELS.NDR;
  if (status === 'LABEL_GENERATED' || status === 'PICKUP_SCHEDULED') return CUSTOMER_LABELS.BOOKED;
  return 'Being prepared';
}

const iso = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString() : null);
const dateOnly = (d: string | Date | null | undefined) => (d ? String(d instanceof Date ? d.toISOString() : d).slice(0, 10) : null);

/**
 * The one customer-safe shipment read model, used by the order page,
 * /track-order and the app. Source: the live courier_shipments booking (manual
 * or Amazon) first, else the legacy shiprocket_orders row.
 *
 * Never returns internal notes, cost, staff ids, documents or raw payloads.
 * Returns null while `manual_shipping.enabled` is off, so callers keep their
 * previous payload byte for byte.
 */
@Injectable()
export class CustomerShipmentService {
  constructor(
    private readonly repo: ManualShipmentRepository,
    private readonly legacy: ShippingRepository,
    private readonly flag: ManualShippingFlag,
    private readonly settings: SettingsService,
  ) {}

  async forOrder(order: { id: string; status: string }): Promise<{ shipment: CustomerShipment | null; tracking: CustomerTracking } | null> {
    if (!(await this.flag.enabled())) return null;
    const shipment = await this.shipmentFor(order.id);
    const hold = await this.repo.activeHold(order.id);
    const progress = customerProgress({ orderStatus: order.status, shipmentStatus: shipment?.status ?? null, onHold: Boolean(hold) });
    const needsSupport = progress.exception === 'delivery_failed' || progress.exception === 'on_hold';
    return {
      shipment,
      tracking: {
        stepIndex: progress.currentIndex,
        step: progress.current,
        exception: progress.exception,
        expectedDeliveryOn: shipment?.expectedDeliveryOn ?? null,
        actionNeeded: hold && progress.currentIndex < 2 ? { message: hold.customerMessage ?? 'We need a quick word with you about this order. Please contact us.' } : null,
        support: needsSupport ? await this.support() : null,
        live: Boolean(shipment && LIVE_STEPS.has(shipment.status)) && !progress.done,
      },
    };
  }

  enabled(): Promise<boolean> {
    return this.flag.enabled();
  }

  /** Status of the order's live manual booking, or null when there is none (works with the flag off too). */
  async liveManualStatus(orderId: string): Promise<string | null> {
    const live = await this.repo.liveShipmentForOrder(orderId);
    return live && live.provider === MANUAL_PROVIDER ? live.status : null;
  }

  private async shipmentFor(orderId: string): Promise<CustomerShipment | null> {
    const live = await this.repo.liveShipmentForOrder(orderId);
    if (live && live.provider !== 'shiprocket') return this.fromCourier(live);
    const [sr] = await this.legacy.findByOrder(orderId);
    if (sr?.awbCode) {
      const status = mapShiprocketCourierStatus(sr.status) ?? 'IN_TRANSIT';
      if (status === 'CANCELLED') return null;
      return {
        courierName: sr.courierName ?? null,
        trackingNumber: sr.awbCode,
        awbCode: sr.awbCode,
        // Shiprocket's own tracking page; only ever used for Shiprocket shipments.
        trackingUrl: sr.trackingUrl ?? `https://shiprocket.co/tracking/${sr.awbCode}`,
        status,
        statusLabel: labelFor(status),
        lastUpdatedAt: iso(sr.updatedAt),
        expectedDeliveryOn: null,
        estimatedDelivery: null,
        events: [],
      };
    }
    return null;
  }

  private async fromCourier(s: NonNullable<Awaited<ReturnType<ManualShipmentRepository['liveShipmentForOrder']>>>): Promise<CustomerShipment> {
    const manual = s.provider === MANUAL_PROVIDER;
    const [details, rows] = await Promise.all([manual ? this.repo.details(s.id) : Promise.resolve(null), this.repo.events(s.id)]);
    const stored = rows as StoredEvent[];
    const visible = manual ? effectiveEvents(stored) : stored.filter((e) => e.normalizedStatus);
    const events: CustomerShipmentEvent[] = visible
      .map((e) => {
        const p = manual ? payloadOf(e) : {};
        return {
          status: String(e.normalizedStatus),
          label: labelFor(String(e.normalizedStatus), p.ndrReason),
          // Only the message staff wrote for the customer; never the provider's raw text.
          message: manual ? (p.customerMessage ?? null) : null,
          location: e.location ?? null,
          occurredAt: e.occurredAt.toISOString(),
        };
      })
      .reverse();
    const lastNdr = manual ? [...effectiveEvents(stored)].reverse().find((e) => e.normalizedStatus === 'NDR') : undefined;
    const expected = dateOnly(details?.expectedDeliveryOn ?? null);
    return {
      courierName: s.carrierName ?? null,
      trackingNumber: s.trackingId ?? null,
      awbCode: s.trackingId ?? null,
      trackingUrl: details?.trackingUrl ?? null,
      status: s.status,
      statusLabel: labelFor(s.status, s.status === 'NDR' && lastNdr ? payloadOf(lastNdr).ndrReason : null),
      lastUpdatedAt: iso(s.lastTrackedAt ?? s.updatedAt),
      expectedDeliveryOn: expected,
      estimatedDelivery: expected,
      events,
    };
  }

  private async support() {
    const phone = (await this.settings.getSettingValue('support_phone').catch(() => null)) ?? DEFAULT_SUPPORT.phoneDisplay;
    const whatsapp = await this.settings.getSettingValue('support_whatsapp').catch(() => null);
    const tel = `+${phone.replace(/\D/g, '')}`;
    return { phoneDisplay: phone, phoneTel: tel.length >= 11 ? tel : DEFAULT_SUPPORT.phoneTel, whatsapp: whatsapp ? `+${whatsapp.replace(/\D/g, '')}` : null };
  }
}
