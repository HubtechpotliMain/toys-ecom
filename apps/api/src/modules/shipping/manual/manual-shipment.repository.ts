import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, inArray, isNull, ne, sql } from 'drizzle-orm';
import {
  courierDocuments,
  courierShipments,
  courierTrackingEvents,
  createDatabase,
  manualShipmentDetails,
  orderHolds,
  orderShipmentPackages,
  orders,
  shiprocketOrders,
  shipmentNotificationOutbox,
  type DbTransaction,
} from '@repo/database';
import { DRIZZLE } from '../../../common/constants';
import { MANUAL_PROVIDER } from '../courier/manual-provider';

export type ShipmentRow = typeof courierShipments.$inferSelect;
export type DetailsRow = typeof manualShipmentDetails.$inferSelect;
export type EventRow = typeof courierTrackingEvents.$inferSelect;
export type HoldRow = typeof orderHolds.$inferSelect;
export type OutboxRow = typeof shipmentNotificationOutbox.$inferSelect;

const LIVE = sql`${courierShipments.status} NOT IN ('CANCELLED', 'FAILED')`;

@Injectable()
export class ManualShipmentRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}

  get db() {
    return this.drizzle.db;
  }

  private q(tx?: DbTransaction) {
    return tx ?? this.db;
  }

  // ─── Shipments ──────────────────────────────────────────────────────────────
  async liveShipmentForOrder(orderId: string, tx?: DbTransaction): Promise<ShipmentRow | null> {
    const [row] = await this.q(tx)
      .select()
      .from(courierShipments)
      .where(and(eq(courierShipments.orderId, orderId), LIVE))
      .orderBy(desc(courierShipments.createdAt))
      .limit(1);
    return row ?? null;
  }

  /** The order's manual shipment: the live one, else the latest (cancelled) one. */
  async latestManualForOrder(orderId: string): Promise<ShipmentRow | null> {
    const [row] = await this.db
      .select()
      .from(courierShipments)
      .where(and(eq(courierShipments.orderId, orderId), eq(courierShipments.provider, MANUAL_PROVIDER)))
      .orderBy(sql`CASE WHEN ${courierShipments.status} IN ('CANCELLED', 'FAILED') THEN 1 ELSE 0 END`, desc(courierShipments.createdAt))
      .limit(1);
    return row ?? null;
  }

  /** A live shipment (any provider) carrying this AWB on another order. */
  async liveShipmentWithAwb(awb: string, exceptOrderId: string, tx?: DbTransaction) {
    const [row] = await this.q(tx)
      .select({ id: courierShipments.id, orderId: courierShipments.orderId, orderNumber: orders.orderNumber, provider: courierShipments.provider })
      .from(courierShipments)
      .innerJoin(orders, eq(orders.id, courierShipments.orderId))
      .where(and(sql`upper(${courierShipments.trackingId}) = ${awb}`, LIVE, ne(courierShipments.orderId, exceptOrderId)))
      .limit(1);
    return row ?? null;
  }

  async insertShipment(v: typeof courierShipments.$inferInsert, tx: DbTransaction) {
    const [row] = await tx.insert(courierShipments).values(v).returning();
    return row!;
  }

  /** Compare-and-set on the status the admin saw; null when someone else moved it first. */
  async casShipment(id: string, expected: string, patch: Partial<typeof courierShipments.$inferInsert>, tx: DbTransaction) {
    const [row] = await tx
      .update(courierShipments)
      .set({ ...patch, updatedAt: new Date() })
      .where(and(eq(courierShipments.id, id), eq(courierShipments.status, expected)))
      .returning();
    return row ?? null;
  }

  /** The admin-entered packed parcel, when one exists, for the booking snapshot. */
  async packageFor(orderId: string, tx?: DbTransaction): Promise<unknown | null> {
    const [row] = await this.q(tx).select({ packages: orderShipmentPackages.packages }).from(orderShipmentPackages).where(eq(orderShipmentPackages.orderId, orderId)).limit(1);
    return row ? { source: 'admin_package', packages: row.packages } : null;
  }

  /** A Shiprocket shipment made through the legacy buttons that is still alive. */
  async hasLegacyShiprocketBooking(orderId: string): Promise<boolean> {
    const [row] = await this.db.select({ status: shiprocketOrders.status, sid: shiprocketOrders.shiprocketShipmentId }).from(shiprocketOrders).where(eq(shiprocketOrders.orderId, orderId)).limit(1);
    if (!row?.sid) return false;
    const s = String(row.status ?? '').toLowerCase();
    return !(s.includes('cancel') || s === 'create_failed');
  }

  // ─── Details ────────────────────────────────────────────────────────────────
  async details(shipmentId: string, tx?: DbTransaction): Promise<DetailsRow | null> {
    const [row] = await this.q(tx).select().from(manualShipmentDetails).where(eq(manualShipmentDetails.shipmentId, shipmentId)).limit(1);
    return row ?? null;
  }

  insertDetails(v: typeof manualShipmentDetails.$inferInsert, tx: DbTransaction) {
    return tx.insert(manualShipmentDetails).values(v);
  }

  updateDetails(shipmentId: string, v: Partial<typeof manualShipmentDetails.$inferInsert>, tx: DbTransaction) {
    return tx.update(manualShipmentDetails).set({ ...v, updatedAt: new Date() }).where(eq(manualShipmentDetails.shipmentId, shipmentId));
  }

  // ─── Events ─────────────────────────────────────────────────────────────────
  async insertEvent(v: typeof courierTrackingEvents.$inferInsert, tx: DbTransaction): Promise<EventRow> {
    const [row] = await tx.insert(courierTrackingEvents).values(v).returning();
    return row!;
  }

  events(shipmentId: string, tx?: DbTransaction): Promise<EventRow[]> {
    return this.q(tx)
      .select()
      .from(courierTrackingEvents)
      .where(eq(courierTrackingEvents.shipmentId, shipmentId))
      .orderBy(asc(courierTrackingEvents.occurredAt), asc(courierTrackingEvents.createdAt));
  }

  async event(shipmentId: string, eventId: string, tx?: DbTransaction): Promise<EventRow | null> {
    const [row] = await this.q(tx)
      .select()
      .from(courierTrackingEvents)
      .where(and(eq(courierTrackingEvents.shipmentId, shipmentId), eq(courierTrackingEvents.id, eventId)))
      .limit(1);
    return row ?? null;
  }

  documents(shipmentId: string) {
    return this.db.select().from(courierDocuments).where(eq(courierDocuments.shipmentId, shipmentId)).orderBy(asc(courierDocuments.createdAt));
  }

  // ─── Holds ──────────────────────────────────────────────────────────────────
  async activeHold(orderId: string, tx?: DbTransaction): Promise<HoldRow | null> {
    const [row] = await this.q(tx)
      .select()
      .from(orderHolds)
      .where(and(eq(orderHolds.orderId, orderId), isNull(orderHolds.releasedAt)))
      .limit(1);
    return row ?? null;
  }

  // ─── Outbox ─────────────────────────────────────────────────────────────────
  /** Insert-only and deduplicated; returns the row id when it was new. */
  async enqueueOutbox(v: typeof shipmentNotificationOutbox.$inferInsert, tx: DbTransaction): Promise<string | null> {
    const rows = await tx
      .insert(shipmentNotificationOutbox)
      .values(v)
      .onConflictDoNothing({ target: shipmentNotificationOutbox.dedupeKey })
      .returning({ id: shipmentNotificationOutbox.id });
    return rows[0]?.id ?? null;
  }

  /** The last kind actually announced for a shipment, so the same step is not announced twice in a row. */
  async lastNotifiedKind(shipmentId: string, tx?: DbTransaction): Promise<string | null> {
    const [row] = await this.q(tx)
      .select({ kind: shipmentNotificationOutbox.kind })
      .from(shipmentNotificationOutbox)
      .where(and(eq(shipmentNotificationOutbox.shipmentId, shipmentId), ne(shipmentNotificationOutbox.status, 'skipped')))
      .orderBy(desc(shipmentNotificationOutbox.createdAt))
      .limit(1);
    return row?.kind ?? null;
  }

  /** Claims a pending row for sending; null when another worker has it. */
  async claimOutbox(id: string): Promise<OutboxRow | null> {
    const [row] = await this.db
      .update(shipmentNotificationOutbox)
      .set({ status: 'sending', attempts: sql`${shipmentNotificationOutbox.attempts} + 1`, updatedAt: new Date() })
      .where(and(eq(shipmentNotificationOutbox.id, id), inArray(shipmentNotificationOutbox.status, ['pending'])))
      .returning();
    return row ?? null;
  }

  finishOutbox(id: string, status: 'sent' | 'failed' | 'pending' | 'skipped', lastError: string | null) {
    return this.db
      .update(shipmentNotificationOutbox)
      .set({ status, lastError, ...(status === 'sent' ? { sentAt: new Date() } : {}), updatedAt: new Date() })
      .where(eq(shipmentNotificationOutbox.id, id));
  }

  /** Pending rows older than `olderThanMs` (enqueue lost) and rows stuck in "sending" (worker died). */
  dueOutbox(olderThanMs: number, limit: number) {
    return this.db
      .select({ id: shipmentNotificationOutbox.id, status: shipmentNotificationOutbox.status })
      .from(shipmentNotificationOutbox)
      .where(
        sql`(${shipmentNotificationOutbox.status} = 'pending' AND ${shipmentNotificationOutbox.createdAt} < now() - (${olderThanMs} * interval '1 millisecond'))
          OR (${shipmentNotificationOutbox.status} = 'sending' AND ${shipmentNotificationOutbox.updatedAt} < now() - interval '10 minutes')`,
      )
      .orderBy(asc(shipmentNotificationOutbox.createdAt))
      .limit(limit);
  }

  /** A stuck "sending" row goes back to pending (at most 3 attempts in all). */
  releaseStuckOutbox(id: string) {
    return this.db
      .update(shipmentNotificationOutbox)
      .set({
        status: sql`CASE WHEN ${shipmentNotificationOutbox.attempts} >= 3 THEN 'failed' ELSE 'pending' END`,
        updatedAt: new Date(),
      })
      .where(and(eq(shipmentNotificationOutbox.id, id), eq(shipmentNotificationOutbox.status, 'sending')));
  }

  async outbox(id: string): Promise<OutboxRow | null> {
    const [row] = await this.db.select().from(shipmentNotificationOutbox).where(eq(shipmentNotificationOutbox.id, id)).limit(1);
    return row ?? null;
  }
}
