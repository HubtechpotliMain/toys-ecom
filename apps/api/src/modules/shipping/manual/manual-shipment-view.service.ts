import { Injectable } from '@nestjs/common';
import { inArray } from 'drizzle-orm';
import { adminUsers } from '@repo/database';
import {
  ADMIN_LABELS,
  allowedNext,
  isManualShipmentStatus,
  primaryNext,
  secondaryNext,
  type ManualShipmentStatus,
} from '@repo/utils';
import { OrdersRepository } from '../../orders/orders.repository';
import { MANUAL_PROVIDER } from '../courier/manual-provider';
import { resolveCodAmount } from '../courier/rate-comparison';
import { CORRECTION_CODE, effectiveEvents, latestCorrectable, payloadOf, undoableEventId, type StoredEvent } from './manual-shipment.core';
import { ManualShipmentRepository } from './manual-shipment.repository';
import { ManualPartnersService } from './manual-partners.service';
import { ManualShippingFlag } from './manual-shipping.flag';
import { ManualShipmentService } from './manual-shipment.service';

export interface Viewer {
  adminId: string;
  canCorrect: boolean;
}

type Address = {
  fullName?: string;
  name?: string;
  phone?: string;
  line1?: string;
  addressLine1?: string;
  line2?: string;
  addressLine2?: string;
  landmark?: string;
  city?: string;
  state?: string;
  pincode?: string;
  postalCode?: string;
};

/**
 * The admin read model for an order's manual shipment (staff only — it
 * carries the internal note, cost, staff ids and the address to copy onto the
 * partner panel). The customer model is CustomerShipmentService.
 */
@Injectable()
export class ManualShipmentViewService {
  constructor(
    private readonly repo: ManualShipmentRepository,
    private readonly partners: ManualPartnersService,
    private readonly flag: ManualShippingFlag,
    private readonly orders: OrdersRepository,
    private readonly booking: ManualShipmentService,
  ) {}

  async view(orderId: string, viewer: Viewer) {
    const enabled = await this.flag.enabled();
    if (!enabled) return { enabled: false as const };
    const [order] = await this.orders.findById(orderId);
    if (!order) return { enabled: true as const, order: null };
    const [partners, shipment, hold, eligibility] = await Promise.all([
      this.partners.list(),
      this.repo.latestManualForOrder(orderId),
      this.repo.activeHold(orderId),
      this.booking.eligibility(orderId),
    ]);
    const live = await this.repo.liveShipmentForOrder(orderId);
    const otherProviderLive = live && live.provider !== MANUAL_PROVIDER ? { provider: live.provider, status: live.status } : null;

    return {
      enabled: true as const,
      eligibility,
      otherProviderLive,
      hold: hold ? { id: hold.id, reasonCode: hold.reasonCode, customerMessage: hold.customerMessage, internalNote: hold.internalNote, placedBy: hold.placedBy, placedAt: hold.placedAt } : null,
      partners: partners.filter((p) => p.active),
      copy: this.copyPanel(order),
      shipment: shipment ? await this.shipmentView(shipment, viewer, partners) : null,
    };
  }

  private async shipmentView(
    shipment: NonNullable<Awaited<ReturnType<ManualShipmentRepository['latestManualForOrder']>>>,
    viewer: Viewer,
    partners: Awaited<ReturnType<ManualPartnersService['list']>>,
  ) {
    const [details, events, documents] = await Promise.all([
      this.repo.details(shipment.id),
      this.repo.events(shipment.id),
      this.repo.documents(shipment.id),
    ]);
    const stored = events as StoredEvent[];
    const effective = new Set(effectiveEvents(stored).map((e) => e.id));
    const names = await this.adminNames(stored.map((e) => payloadOf(e).adminId).filter((x): x is string => Boolean(x)));
    const status = isManualShipmentStatus(shipment.status) ? shipment.status : ('BOOKED' as ManualShipmentStatus);
    const partner = partners.find((p) => p.key === (details?.partnerKey ?? shipment.carrierId)) ?? null;
    const live = shipment.status !== 'CANCELLED' && shipment.status !== 'FAILED';
    const correctable = latestCorrectable(stored);
    return {
      id: shipment.id,
      status,
      statusLabel: ADMIN_LABELS[status],
      live,
      allowedNext: live ? allowedNext(status) : [],
      primaryNext: live ? primaryNext(status) : null,
      secondaryNext: live ? secondaryNext(status) : [],
      partner: { key: details?.partnerKey ?? shipment.carrierId, displayName: shipment.carrierName, panelUrl: partner?.panelUrl ?? null },
      awb: shipment.trackingId,
      trackingUrl: details?.trackingUrl ?? null,
      bookedAt: details?.bookedAt ?? shipment.createdAt,
      bookedBy: shipment.bookedBy,
      expectedPickupOn: details?.expectedPickupOn ?? null,
      expectedDeliveryOn: details?.expectedDeliveryOn ?? null,
      partnerReference: details?.partnerReference ?? null,
      internalNote: details?.internalNote ?? null,
      costPaid: shipment.confirmedTotal === null ? null : Number(shipment.confirmedTotal),
      paymentMode: shipment.paymentMode,
      codAmount: Number(shipment.codAmount),
      cancelReason: shipment.cancelReason,
      lastEventAt: shipment.lastTrackedAt,
      events: stored.map((e) => {
        const p = payloadOf(e);
        const isCorrection = e.providerCode === CORRECTION_CODE;
        return {
          id: e.id,
          status: e.normalizedStatus,
          label: isCorrection ? (p.kind === 'undo' ? 'Undo' : 'Correction') : ADMIN_LABELS[e.normalizedStatus as ManualShipmentStatus] ?? e.providerCode,
          occurredAt: e.occurredAt,
          recordedAt: e.createdAt,
          location: e.location,
          customerMessage: p.customerMessage ?? null,
          internalNote: p.internalNote ?? null,
          ndrReason: p.ndrReason ?? null,
          notified: Boolean(p.notify),
          recordedBy: p.adminId ? { id: p.adminId, name: names.get(p.adminId) ?? null } : null,
          voided: !isCorrection && e.normalizedStatus !== null && !effective.has(e.id) && e.normalizedStatus !== 'BOOKED' ? true : false,
          correction: isCorrection ? { correctsEventId: p.correctsEventId ?? null, reason: p.reason ?? null } : null,
        };
      }),
      documents: documents.map((d) => ({ id: d.id, type: d.type, format: d.format, sizeBytes: d.sizeBytes, createdAt: d.createdAt })),
      undoableEventId: live ? undoableEventId(stored, viewer.adminId, new Date()) : null,
      correctableEventId: live && viewer.canCorrect ? (correctable?.id ?? null) : null,
      canEditBooking: live && (status === 'BOOKED' || viewer.canCorrect),
    };
  }

  /** Exactly what staff type into the partner's seller panel by hand. */
  private copyPanel(order: { orderNumber: string; totalAmount: string; paymentMethod: string | null; paymentStatus: string; shippingAddress: unknown; guestPhone: string | null }) {
    const a = (order.shippingAddress ?? {}) as Address;
    const line1 = a.line1 ?? a.addressLine1 ?? '';
    const line2 = a.line2 ?? a.addressLine2 ?? '';
    const pincode = a.pincode ?? a.postalCode ?? '';
    const cod = resolveCodAmount(order);
    return {
      customerName: a.fullName ?? a.name ?? '',
      phone: a.phone ?? order.guestPhone ?? '',
      address: [line1, line2, a.landmark, a.city, a.state, pincode].filter(Boolean).join(', '),
      pincode,
      city: a.city ?? '',
      state: a.state ?? '',
      orderNumber: order.orderNumber,
      declaredValue: Number(order.totalAmount),
      cod: cod.isCod ? { amount: cod.codAmount } : null,
    };
  }

  private async adminNames(ids: string[]) {
    const unique = [...new Set(ids)];
    const map = new Map<string, string>();
    if (!unique.length) return map;
    const rows = await this.repo.db
      .select({ id: adminUsers.id, firstName: adminUsers.firstName, lastName: adminUsers.lastName })
      .from(adminUsers)
      .where(inArray(adminUsers.id, unique));
    for (const r of rows) map.set(r.id, `${r.firstName} ${r.lastName}`.trim());
    return map;
  }
}
