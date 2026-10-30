import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { OrderEngineService } from '../../orders/order-engine/order-engine.service';
import { CourierRepository, type CourierShipmentRow } from './courier.repository';
import { estimateSavings, reconcile, summarize, type QuoteFact, type ShipmentFact } from './courier-analytics';

const num = (v: string | number | null | undefined) => (v === null || v === undefined ? null : Number(v));

function toFact(s: CourierShipmentRow): ShipmentFact {
  const snap = (s.chargeableSnapshot ?? {}) as { chargeableKg?: number };
  return {
    id: s.id,
    orderId: s.orderId,
    provider: s.provider,
    carrierName: s.carrierName,
    status: s.status,
    paymentMode: s.paymentMode,
    destinationState: s.destinationState,
    quotedTotal: num(s.quotedTotal),
    confirmedTotal: num(s.confirmedTotal),
    invoicedTotal: num(s.invoicedTotal),
    chargeableKg: typeof snap.chargeableKg === 'number' ? snap.chargeableKg : null,
    courierBilledGrams: s.courierBilledGrams,
    createdAt: s.createdAt,
    deliveredAt: s.deliveredAt,
  };
}

/** Shipments list, analytics and cost reconciliation for the Shipping admin pages. */
@Injectable()
export class CourierReportingService {
  constructor(
    private readonly repo: CourierRepository,
    private readonly orderEngine: OrderEngineService,
  ) {}

  list(filter: { provider?: string; status?: string; from?: string; to?: string; limit?: number; offset?: number }) {
    return this.repo.listShipments({
      provider: filter.provider,
      status: filter.status,
      from: filter.from ? new Date(filter.from) : undefined,
      to: filter.to ? new Date(filter.to) : undefined,
      limit: Math.min(Math.max(filter.limit ?? 50, 1), 100),
      offset: Math.max(filter.offset ?? 0, 0),
    });
  }

  uncertain() {
    return this.repo.listUncertain();
  }

  private window(from?: string, to?: string) {
    const end = to ? new Date(to) : new Date();
    const start = from ? new Date(from) : new Date(end.getTime() - 30 * 86_400_000);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) throw new BadRequestException('Invalid date range.');
    return { start, end };
  }

  async analytics(from?: string, to?: string) {
    const { start, end } = this.window(from, to);
    const rows = await this.repo.listForAnalytics(start, end);
    const facts = rows.map(toFact);
    const summary = summarize(facts);

    // Estimated savings: only shipments booked from a stored quote that had comparable siblings.
    const booked = rows.filter((r) => r.quoteId && r.status !== 'CANCELLED');
    const quotes = await this.repo.listQuotesForOrders([...new Set(booked.map((r) => r.orderId))]);
    const quoteFacts: QuoteFact[] = quotes.map((q) => ({
      quoteId: q.id,
      orderId: q.orderId,
      provider: q.provider,
      totalCharge: Number(q.totalCharge),
      packageHash: q.packageHash,
      bookable: ((q.rate as { ineligibleReasons?: string[] })?.ineligibleReasons ?? []).length === 0,
      createdAt: q.createdAt,
    }));
    let total = 0;
    let counted = 0;
    for (const r of booked) {
      const q = quotes.find((x) => x.id === r.quoteId);
      if (!q) continue;
      const s = estimateSavings({ quoteId: q.id, orderId: q.orderId, packageHash: q.packageHash, totalCharge: Number(q.totalCharge), createdAt: q.createdAt }, quoteFacts);
      if (s) {
        total += s.estimatedSaving;
        counted += 1;
      }
    }
    return {
      range: { from: start.toISOString(), to: end.toISOString() },
      ...summary,
      // Estimate vs the cheapest comparable alternative quote; NOT money actually saved.
      estimatedSavings: { total: Math.round(total * 100) / 100, shipmentsCompared: counted, isEstimate: true as const },
    };
  }

  async reconciliation(limit = 100) {
    const rows = await this.repo.listForReconciliation(Math.min(limit, 200));
    return rows.map((s) => {
      const fact = toFact(s);
      return { shipment: { id: s.id, orderId: s.orderId, provider: s.provider, carrierName: s.carrierName, trackingId: s.trackingId, status: s.status }, ...reconcile(fact) };
    });
  }

  /** The cost the courier actually billed. Never inferred — an admin copies it from the courier's invoice. */
  async recordInvoice(
    shipmentId: string,
    dto: { invoicedTotal: number; billedWeightGrams?: number; note?: string },
    adminId?: string,
  ) {
    const s = await this.repo.getShipment(shipmentId);
    if (!s) throw new NotFoundException('Shipment not found');
    if (!Number.isFinite(dto.invoicedTotal) || dto.invoicedTotal <= 0 || dto.invoicedTotal > 1_000_000) {
      throw new BadRequestException('Enter the invoiced shipping amount in rupees (greater than 0).');
    }
    if (dto.billedWeightGrams !== undefined && (!Number.isInteger(dto.billedWeightGrams) || dto.billedWeightGrams <= 0)) {
      throw new BadRequestException('Billed weight must be a whole number of grams.');
    }
    const row = await this.repo.updateShipment(shipmentId, {
      invoicedTotal: dto.invoicedTotal.toFixed(2),
      courierBilledGrams: dto.billedWeightGrams ?? s.courierBilledGrams,
      invoicedNote: dto.note?.trim().slice(0, 500) || null,
      invoicedAt: new Date(),
    });
    await this.orderEngine.appendNote(s.orderId, `Courier invoice recorded for ${s.provider}: ₹${dto.invoicedTotal.toFixed(2)}${dto.billedWeightGrams ? `, billed ${dto.billedWeightGrams} g` : ''}.`, adminId, 'admin', { shipmentId });
    return { shipment: row, reconciliation: reconcile(toFact(row)) };
  }
}
