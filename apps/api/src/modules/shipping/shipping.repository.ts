import { Inject, Injectable } from '@nestjs/common';
import { desc, eq } from 'drizzle-orm';
import {
  createDatabase,
  shiprocketOrders,
  shiprocketTracking,
  trackingEvents,
} from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class ShippingRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() {
    return this.drizzle.db;
  }

  create(d: typeof shiprocketOrders.$inferInsert) {
    return this.db.insert(shiprocketOrders).values(d).returning();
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
}
