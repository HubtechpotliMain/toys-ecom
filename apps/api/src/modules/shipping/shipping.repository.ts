import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, isNull, ne, sql } from 'drizzle-orm';
import {
  createDatabase,
  courierShipments,
  orderShipmentPackages,
  shiprocketOrders,
  shiprocketTracking,
  shiprocketWebhookEvents,
  trackingEvents,
} from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class ShippingRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() {
    return this.drizzle.db;
  }

  /**
   * The admin-entered final packed parcel (order_shipment_packages), in grams/cm.
   * Null when none was entered OR when several packages were entered — Shiprocket
   * ships one package per shipment, so a multi-package order must never be
   * silently reduced to its first box (see {@link adminPackageCount}).
   */
  async getAdminPackage(orderId: string) {
    const [row] = await this.db
      .select({ packages: orderShipmentPackages.packages })
      .from(orderShipmentPackages)
      .where(eq(orderShipmentPackages.orderId, orderId))
      .limit(1);
    const list = (row?.packages ?? []) as Array<{ weightGrams: number; lengthCm: number; widthCm: number; heightCm: number }>;
    const only = list.length === 1 ? list[0] : undefined;
    if (!only) return null;
    const { weightGrams, lengthCm, widthCm, heightCm } = only;
    return { weightGrams, lengthCm, widthCm, heightCm };
  }

  async adminPackageCount(orderId: string): Promise<number> {
    const [row] = await this.db
      .select({ packages: orderShipmentPackages.packages })
      .from(orderShipmentPackages)
      .where(eq(orderShipmentPackages.orderId, orderId))
      .limit(1);
    return Array.isArray(row?.packages) ? (row.packages as unknown[]).length : 0;
  }

  /**
   * A live booking at a non-legacy courier (Amazon). Cancelled / failed ones do
   * not count, and neither does the `shiprocket` mirror row the unified booking
   * flow writes — that is this same Shiprocket booking, not a competing one.
   */
  async findActiveCourierShipment(orderId: string) {
    const [row] = await this.db
      .select({ id: courierShipments.id, provider: courierShipments.provider, status: courierShipments.status })
      .from(courierShipments)
      .where(
        and(
          eq(courierShipments.orderId, orderId),
          ne(courierShipments.provider, 'shiprocket'),
          sql`${courierShipments.status} NOT IN ('CANCELLED', 'FAILED')`,
        ),
      )
      .limit(1);
    return row ?? null;
  }

  create(d: typeof shiprocketOrders.$inferInsert) {
    return this.db.insert(shiprocketOrders).values(d).returning();
  }

  /**
   * First shipment attempt for an order. `order_id` is unique, so a concurrent
   * first attempt inserts nothing and gets undefined back instead of a 500.
   */
  async createAttemptRow(orderId: string) {
    const [row] = await this.db
      .insert(shiprocketOrders)
      .values({ orderId, status: 'create_pending' })
      .onConflictDoNothing({ target: shiprocketOrders.orderId })
      .returning();
    return row;
  }

  /**
   * Re-claims an existing attempt row for a retry. Single conditional UPDATE:
   * only one caller wins while a create is in flight; a claim older than two
   * minutes is treated as abandoned (process crash) and may be taken over.
   */
  claimCreateAttempt(id: string) {
    return this.db
      .update(shiprocketOrders)
      .set({ status: 'create_pending', updatedAt: new Date() })
      .where(
        and(
          eq(shiprocketOrders.id, id),
          isNull(shiprocketOrders.shiprocketShipmentId),
          sql`(${shiprocketOrders.status} <> 'create_pending' or ${shiprocketOrders.updatedAt} < now() - interval '2 minutes')`,
        ),
      )
      .returning();
  }

  findByOrder(orderId: string) {
    return this.db.select().from(shiprocketOrders).where(eq(shiprocketOrders.orderId, orderId)).limit(1);
  }

  findById(id: string) {
    return this.db.select().from(shiprocketOrders).where(eq(shiprocketOrders.id, id)).limit(1);
  }

  findByAwb(awb: string) {
    return this.db.select().from(shiprocketOrders).where(eq(shiprocketOrders.awbCode, awb)).limit(1);
  }

  findByShiprocketShipmentId(shipmentId: string) {
    return this.db
      .select()
      .from(shiprocketOrders)
      .where(eq(shiprocketOrders.shiprocketShipmentId, shipmentId))
      .limit(1);
  }

  update(id: string, d: Partial<typeof shiprocketOrders.$inferInsert>) {
    return this.db
      .update(shiprocketOrders)
      .set({ ...d, updatedAt: new Date() })
      .where(eq(shiprocketOrders.id, id))
      .returning();
  }

  addTracking(d: typeof shiprocketTracking.$inferInsert) {
    return this.db.insert(shiprocketTracking).values(d);
  }

  getTracking(shiprocketOrderId: string) {
    return this.db
      .select()
      .from(shiprocketTracking)
      .where(eq(shiprocketTracking.shiprocketOrderId, shiprocketOrderId))
      .orderBy(desc(shiprocketTracking.timestamp));
  }

  addTrackingEvent(d: typeof trackingEvents.$inferInsert) {
    return this.db.insert(trackingEvents).values(d);
  }

  getTrackingEvents(shiprocketOrderId: string) {
    return this.db
      .select()
      .from(trackingEvents)
      .where(eq(trackingEvents.shiprocketOrderId, shiprocketOrderId))
      .orderBy(desc(trackingEvents.occurredAt));
  }

  // ─── Webhook idempotency ────────────────────────────────────────────────────

  findWebhookByHash(payloadHash: string) {
    return this.db
      .select()
      .from(shiprocketWebhookEvents)
      .where(eq(shiprocketWebhookEvents.payloadHash, payloadHash))
      .limit(1);
  }

  saveWebhookEvent(d: typeof shiprocketWebhookEvents.$inferInsert) {
    return this.db.insert(shiprocketWebhookEvents).values(d).returning();
  }

  markWebhookProcessed(id: string) {
    return this.db
      .update(shiprocketWebhookEvents)
      .set({ processed: true, processedAt: new Date(), updatedAt: new Date() })
      .where(eq(shiprocketWebhookEvents.id, id));
  }
}
