import { Injectable, Logger } from '@nestjs/common';
import { QUEUE_NAMES } from '../../../common/constants';
import { QueueService } from '../../../queue/queue.module';
import { OrdersRepository } from '../../orders/orders.repository';
import { InventoryLockService } from '../../inventory/inventory-lock.service';
import { AnalyticsEventPublisher } from '../../analytics/events/analytics-event.publisher';
import { MarketingEventPublisher } from '../../marketing/events/marketing-event.publisher';
import type { WrittenEvent } from './manual-shipment.writer';

export interface CommittedWrite {
  orderId: string;
  shipmentId: string;
  written: WrittenEvent[];
  partner: string;
  awb: string | null;
  adminId: string;
}

/**
 * Everything that must happen only after a manual-shipment write has
 * committed: hand outbox rows to the worker, publish events, restock a
 * returned parcel. Each step is best effort and logged; the outbox sweeper
 * picks up any notification whose enqueue was lost.
 */
@Injectable()
export class ManualShipmentEffects {
  private readonly logger = new Logger(ManualShipmentEffects.name);

  constructor(
    private readonly queue: QueueService,
    private readonly orders: OrdersRepository,
    private readonly inventoryLock: InventoryLockService,
    private readonly analytics: AnalyticsEventPublisher,
    private readonly marketing: MarketingEventPublisher,
  ) {}

  async afterCommit(c: CommittedWrite) {
    for (const w of c.written) {
      // One structured line per status change: the metric for dashboards and alerts.
      this.logger.log(`METRIC manual_shipment_status_changed status=${w.status} order=${c.orderId} shipment=${c.shipmentId} admin=${c.adminId}`);
      if (w.outboxId) {
        await this.queue.addJob(QUEUE_NAMES.SHIPMENT_NOTIFY, 'send', { outboxId: w.outboxId }, { jobId: `shipment-notify:${w.outboxId}` });
      }
    }
    const [order] = await this.orders.findById(c.orderId).catch(() => [] as never[]);
    for (const w of c.written) {
      this.safe(() =>
        this.analytics.emit({
          eventName: 'shipment.status_changed',
          userId: order?.userId ?? undefined,
          sourceModule: 'orders',
          properties: { orderId: c.orderId, orderNumber: order?.orderNumber, shipmentId: c.shipmentId, provider: 'manual', partner: c.partner, status: w.status, awb: c.awb },
        }),
      );
      if (w.status === 'DELIVERED' && w.orderMoved?.to === 'delivered') {
        // Exactly as the Shiprocket webhook path does.
        if (order?.userId) {
          this.safe(() => this.marketing.emit({ eventType: 'order.delivered', userId: order.userId!, payload: { orderId: c.orderId, orderNumber: order.orderNumber, awb: c.awb } }));
        }
        this.safe(() =>
          this.analytics.emit({ eventName: 'order.delivered', userId: order?.userId ?? undefined, sourceModule: 'orders', properties: { orderId: c.orderId, orderNumber: order?.orderNumber, awb: c.awb } }),
        );
      }
      if (w.status === 'RTO_DELIVERED') {
        // Owner decision (27 Nov 2026): a returned parcel goes straight back into stock.
        // restoreStockForOrder is claim-first, so it restocks at most once per order.
        await this.inventoryLock
          .restoreStockForOrder(c.orderId)
          .then((r) => this.logger.log(`MANUAL_RTO_RESTOCK order=${c.orderId} result=${r}`))
          .catch((err) => this.logger.error(`MANUAL_RTO_RESTOCK_FAILED order=${c.orderId} ${err instanceof Error ? err.message : String(err)}`));
      }
    }
  }

  private safe(fn: () => unknown) {
    try {
      const r = fn();
      if (r && typeof (r as Promise<unknown>).catch === 'function') (r as Promise<unknown>).catch(() => undefined);
    } catch {
      /* events are best effort */
    }
  }
}
