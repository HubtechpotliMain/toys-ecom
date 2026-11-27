import { Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { OrdersRepository } from '../../orders/orders.repository';
import { OrderEngineService } from '../../orders/order-engine/order-engine.service';
import { OrderNotificationService } from '../../notifications/order-notification.service';
import { RedisService } from '../../../redis/redis.module';
import { MANUAL_PROVIDER } from './manual-provider';
import { applyCourierOrderTransition, courierOrderTarget } from './courier-order-effect';
import { CourierRepository } from './courier.repository';
import { CourierProviderRegistry } from './courier-provider.registry';
import { normalizeAmazonEvent, trackingDedupeKey } from './amazon/amazon-mapper';
import { canAdvanceStatus, isTerminalStatus, mapAmazonSummaryStatus, type CourierStatus } from './courier-status';

/** Poll cadence. At 5–20 orders/day this is a handful of calls per cycle, far under Amazon's 5 TPS. */
const SYNC_INTERVAL_MS = 30 * 60_000;
const BATCH_SIZE = 40;
const SPACING_MS = 300;
const LOCK_KEY = 'courier:tracking-sync:lock';
const LOCK_TTL_S = 20 * 60;
const QUOTE_RETENTION_DAYS = 30;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Tracking for directly integrated couriers (Amazon).
 *
 * Amazon's push notifications need an AWS-side destination this deployment does
 * not have, so we poll the documented getTracking operation. Shiprocket is
 * excluded: its webhook already drives its shipments.
 *
 * Invariants: events are insert-only and deduplicated; a shipment's status only
 * moves forward (see canAdvanceStatus), so a late or replayed event can never
 * overwrite a newer state; a failed poll is recorded and retried next cycle.
 */
@Injectable()
export class CourierTrackingService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(CourierTrackingService.name);
  private timer: NodeJS.Timeout | null = null;

  constructor(
    private readonly repo: CourierRepository,
    private readonly registry: CourierProviderRegistry,
    private readonly orders: OrdersRepository,
    private readonly orderEngine: OrderEngineService,
    private readonly notifications: OrderNotificationService,
    private readonly redis: RedisService,
  ) {}

  onModuleInit() {
    this.timer = setInterval(() => void this.runBatch().catch((e) => this.logger.error(`COURIER_SYNC_BATCH_FAILED ${e instanceof Error ? e.message : String(e)}`)), SYNC_INTERVAL_MS);
    this.timer.unref?.();
  }

  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }

  async runBatch(): Promise<{ polled: number; updated: number; failed: number; skipped?: string }> {
    // One instance per cycle (best effort; a duplicate poll is harmless, just wasteful).
    const n = await this.redis.incr(LOCK_KEY, LOCK_TTL_S).catch(() => 1);
    if (n > 1) return { polled: 0, updated: 0, failed: 0, skipped: 'another instance is syncing' };

    let polled = 0;
    let updated = 0;
    let failed = 0;
    try {
      for (const provider of this.registry.all()) {
      // Manual shipments have no feed to poll; staff record them (ManualShipmentService).
      if ((provider.key as string) === MANUAL_PROVIDER) continue;
        if (!provider.capabilities.tracking || !provider.track || provider.capabilities.trackingPush) continue;
        const status = await provider.describe();
        if (!status.enabled || !status.configured || (status.requiresVerification && !status.verified)) continue;
        const due = await this.repo.listTrackable(provider.key, BATCH_SIZE);
        for (const s of due) {
          polled += 1;
          try {
            const r = await this.syncShipment(s.id);
            if (r.changed) updated += 1;
          } catch {
            failed += 1;
          }
          await sleep(SPACING_MS);
        }
      }
      await this.repo.pruneQuotes(QUOTE_RETENTION_DAYS).catch(() => undefined);
    } finally {
      await this.redis.del(LOCK_KEY).catch(() => undefined);
    }
    if (polled) this.logger.log(`COURIER_SYNC polled=${polled} updated=${updated} failed=${failed}`);
    return { polled, updated, failed };
  }

  /** Polls one shipment and applies whatever is new. Safe to call repeatedly. */
  async syncShipment(shipmentId: string): Promise<{ changed: boolean; status: string; newEvents: number }> {
    const shipment = await this.repo.getShipment(shipmentId);
    if (!shipment) throw new NotFoundException('Shipment not found');
    if (shipment.provider === MANUAL_PROVIDER) return { changed: false, status: shipment.status, newEvents: 0 };
    const provider = this.registry.get(shipment.provider);
    if (!provider.track || provider.capabilities.trackingPush) {
      return { changed: false, status: shipment.status, newEvents: 0 };
    }
    if (!shipment.trackingId) return { changed: false, status: shipment.status, newEvents: 0 };
    if (isTerminalStatus(shipment.status as CourierStatus)) return { changed: false, status: shipment.status, newEvents: 0 };

    let snapshot;
    try {
      snapshot = await provider.track({ trackingId: shipment.trackingId, carrierId: shipment.carrierId });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      await this.repo.updateShipment(shipmentId, { trackingSyncError: message.slice(0, 400), lastTrackedAt: new Date() });
      this.logger.warn(`COURIER_TRACK_FAILED shipment=${shipmentId} reason=${message}`);
      throw err;
    }

    // Oldest first, so replaying history walks the status forward in order.
    const events = [...snapshot.events].sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime());
    let newEvents = 0;
    let current = shipment.status as CourierStatus;

    for (const e of events) {
      const mapped = normalizeAmazonEvent(e.providerCode);
      const fresh = await this.repo.insertTrackingEvent({
        shipmentId,
        providerCode: e.providerCode,
        normalizedStatus: mapped,
        description: e.description,
        location: e.location,
        occurredAt: e.occurredAt,
        dedupeKey: trackingDedupeKey(shipmentId, e),
        rawPayload: e.raw as never,
      });
      if (fresh) newEvents += 1;
      if (mapped && canAdvanceStatus(current, mapped)) current = mapped;
    }
    // Amazon's own summary is the freshest single signal; it obeys the same ordering rule.
    const summary = snapshot.summaryStatus ? mapAmazonSummaryStatus(snapshot.summaryStatus) : null;
    if (summary && canAdvanceStatus(current, summary)) current = summary;

    const changed = current !== shipment.status;
    if (changed) {
      const moved = await this.repo.transitionShipmentStatus(shipmentId, [shipment.status], current, {
        lastTrackedAt: new Date(),
        trackingSyncError: null,
        ...(current === 'DELIVERED' ? { deliveredAt: new Date() } : {}),
      });
      if (moved) await this.applyToOrder(shipment.orderId, current, shipment.trackingId);
    } else {
      await this.repo.updateShipment(shipmentId, { lastTrackedAt: new Date(), trackingSyncError: null });
    }
    return { changed, status: current, newEvents };
  }

  /** Drives the order the same way for every provider; stale or inapplicable moves are skipped. */
  private async applyToOrder(orderId: string, status: CourierStatus, trackingId: string | null) {
    const effect = courierOrderTarget(status);
    if (!effect) return;
    const { applied } = await applyCourierOrderTransition(
      { orders: this.orders, engine: this.orderEngine },
      {
        orderId,
        target: effect,
        shipItems: true,
        actorType: 'webhook',
        notes: `Courier tracking: ${status}${trackingId ? ` (${trackingId})` : ''}`,
        metadata: { trackingId, courierStatus: status },
      },
    );
    if (!applied) return;
    if (effect.notify) await this.notifications.sendShipmentUpdate(orderId, effect.notify).catch(() => undefined);
  }
}
