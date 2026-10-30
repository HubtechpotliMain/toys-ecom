import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, gte, inArray, isNull, lte, ne, or, sql } from 'drizzle-orm';
import {
  createDatabase,
  courierBookingAttempts,
  courierDocuments,
  courierPackageTemplates,
  courierQuotes,
  courierShipments,
  courierTrackingEvents,
  orderShipmentPackageRevisions,
  orderShipmentPackages,
  warehouses,
} from '@repo/database';
import { DRIZZLE } from '../../../common/constants';

export type CourierShipmentRow = typeof courierShipments.$inferSelect;
export type CourierQuoteRow = typeof courierQuotes.$inferSelect;

/** Postgres unique_violation. */
export const isUniqueViolation = (err: unknown): boolean => {
  const e = err as { code?: string; cause?: { code?: string } };
  return e?.code === '23505' || e?.cause?.code === '23505';
};

@Injectable()
export class CourierRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() {
    return this.drizzle.db;
  }

  // ─── Warehouses ─────────────────────────────────────────────────────────────
  async getWarehouse(warehouseId: string | null) {
    if (warehouseId) {
      const [w] = await this.db.select().from(warehouses).where(and(eq(warehouses.id, warehouseId), isNull(warehouses.deletedAt))).limit(1);
      if (w) return w;
    }
    const [def] = await this.db
      .select()
      .from(warehouses)
      .where(and(isNull(warehouses.deletedAt), eq(warehouses.isActive, true)))
      .orderBy(desc(warehouses.isDefault), asc(warehouses.priority))
      .limit(1);
    return def ?? null;
  }

  // ─── Admin-entered packages ─────────────────────────────────────────────────
  async getPackages(orderId: string) {
    const [row] = await this.db.select().from(orderShipmentPackages).where(eq(orderShipmentPackages.orderId, orderId)).limit(1);
    return row ?? null;
  }

  /** Upsert + append-only revision in one transaction, so history can never miss an edit. */
  async savePackages(args: {
    orderId: string;
    packages: unknown;
    packageHash: string;
    catalogueEstimate: unknown;
    reason: string | null;
    acknowledgedWarnings: string[];
    adminId?: string;
  }) {
    return this.db.transaction(async (tx) => {
      const [current] = await tx.select().from(orderShipmentPackages).where(eq(orderShipmentPackages.orderId, args.orderId)).limit(1);
      const revision = (current?.revision ?? 0) + 1;
      if (current) {
        await tx
          .update(orderShipmentPackages)
          .set({
            packages: args.packages,
            packageHash: args.packageHash,
            catalogueEstimate: args.catalogueEstimate,
            revision,
            updatedBy: args.adminId ?? null,
            updatedAt: new Date(),
          })
          .where(eq(orderShipmentPackages.id, current.id));
      } else {
        await tx.insert(orderShipmentPackages).values({
          orderId: args.orderId,
          packages: args.packages,
          packageHash: args.packageHash,
          catalogueEstimate: args.catalogueEstimate,
          revision,
          updatedBy: args.adminId ?? null,
        });
      }
      await tx.insert(orderShipmentPackageRevisions).values({
        orderId: args.orderId,
        revision,
        before: current?.packages ?? null,
        after: args.packages,
        reason: args.reason,
        acknowledgedWarnings: args.acknowledgedWarnings,
        changedBy: args.adminId ?? null,
      });
      return { revision, previous: current ?? null };
    });
  }

  listRevisions(orderId: string, limit = 10) {
    return this.db
      .select()
      .from(orderShipmentPackageRevisions)
      .where(eq(orderShipmentPackageRevisions.orderId, orderId))
      .orderBy(desc(orderShipmentPackageRevisions.revision))
      .limit(limit);
  }

  // ─── Templates ──────────────────────────────────────────────────────────────
  listTemplates(includeInactive = false) {
    return this.db
      .select()
      .from(courierPackageTemplates)
      .where(includeInactive ? undefined : eq(courierPackageTemplates.active, true))
      .orderBy(asc(courierPackageTemplates.name));
  }
  async getTemplate(id: string) {
    const [t] = await this.db.select().from(courierPackageTemplates).where(eq(courierPackageTemplates.id, id)).limit(1);
    return t ?? null;
  }
  createTemplate(v: typeof courierPackageTemplates.$inferInsert) {
    return this.db.insert(courierPackageTemplates).values(v).returning();
  }
  updateTemplate(id: string, v: Partial<typeof courierPackageTemplates.$inferInsert>) {
    return this.db.update(courierPackageTemplates).set({ ...v, updatedAt: new Date() }).where(eq(courierPackageTemplates.id, id)).returning();
  }

  // ─── Quotes ─────────────────────────────────────────────────────────────────
  insertQuote(v: typeof courierQuotes.$inferInsert) {
    return this.db.insert(courierQuotes).values(v).returning();
  }
  async getQuote(id: string) {
    const [q] = await this.db.select().from(courierQuotes).where(eq(courierQuotes.id, id)).limit(1);
    return q ?? null;
  }
  listQuotesForOrders(orderIds: string[]) {
    if (!orderIds.length) return Promise.resolve([] as CourierQuoteRow[]);
    return this.db.select().from(courierQuotes).where(inArray(courierQuotes.orderId, orderIds));
  }
  markQuoteBooked(id: string) {
    return this.db.update(courierQuotes).set({ bookedAt: new Date(), updatedAt: new Date() }).where(eq(courierQuotes.id, id));
  }
  /** Quotes older than this are noise; kept short so the table stays small at 5–20 orders/day. */
  pruneQuotes(olderThanDays: number) {
    return this.db
      .delete(courierQuotes)
      .where(
        and(
          lte(courierQuotes.createdAt, sql`now() - (${olderThanDays} * interval '1 day')`),
          sql`NOT EXISTS (SELECT 1 FROM courier_shipments s WHERE s.quote_id = ${courierQuotes.id})`,
        ),
      );
  }

  // ─── Shipments ──────────────────────────────────────────────────────────────
  insertShipment(v: typeof courierShipments.$inferInsert) {
    return this.db.insert(courierShipments).values(v).returning();
  }
  async getShipment(id: string) {
    const [s] = await this.db.select().from(courierShipments).where(eq(courierShipments.id, id)).limit(1);
    return s ?? null;
  }
  async getShipmentByKey(idempotencyKey: string) {
    const [s] = await this.db.select().from(courierShipments).where(eq(courierShipments.idempotencyKey, idempotencyKey)).limit(1);
    return s ?? null;
  }
  async getActiveShipmentForOrder(orderId: string) {
    const [s] = await this.db
      .select()
      .from(courierShipments)
      .where(and(eq(courierShipments.orderId, orderId), sql`${courierShipments.status} NOT IN ('CANCELLED', 'FAILED')`))
      .limit(1);
    return s ?? null;
  }
  listShipmentsForOrder(orderId: string) {
    return this.db.select().from(courierShipments).where(eq(courierShipments.orderId, orderId)).orderBy(desc(courierShipments.createdAt));
  }
  async updateShipment(id: string, v: Partial<typeof courierShipments.$inferInsert>) {
    const [row] = await this.db.update(courierShipments).set({ ...v, updatedAt: new Date() }).where(eq(courierShipments.id, id)).returning();
    if (!row) throw new Error(`Shipment ${id} no longer exists.`);
    return row;
  }
  /** Compare-and-set a status, so a racing writer cannot clobber a newer one. */
  async transitionShipmentStatus(id: string, from: string[], to: string, extra: Partial<typeof courierShipments.$inferInsert> = {}) {
    const [row] = await this.db
      .update(courierShipments)
      .set({ ...extra, status: to, updatedAt: new Date() })
      .where(and(eq(courierShipments.id, id), inArray(courierShipments.status, from)))
      .returning();
    return row ?? null;
  }
  listShipments(filter: { provider?: string; status?: string; from?: Date; to?: Date; limit: number; offset: number }) {
    const conds = [
      filter.provider ? eq(courierShipments.provider, filter.provider) : undefined,
      filter.status ? eq(courierShipments.status, filter.status) : undefined,
      filter.from ? gte(courierShipments.createdAt, filter.from) : undefined,
      filter.to ? lte(courierShipments.createdAt, filter.to) : undefined,
    ].filter(Boolean) as ReturnType<typeof eq>[];
    return this.db
      .select()
      .from(courierShipments)
      .where(conds.length ? and(...conds) : undefined)
      .orderBy(desc(courierShipments.createdAt))
      .limit(filter.limit)
      .offset(filter.offset);
  }
  /** In-flight shipments that tracking sync should poll. */
  listTrackable(provider: string, limit: number) {
    return this.db
      .select()
      .from(courierShipments)
      .where(
        and(
          eq(courierShipments.provider, provider),
          inArray(courierShipments.status, ['BOOKED', 'LABEL_GENERATED', 'PICKUP_SCHEDULED', 'PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'NDR', 'DELIVERY_FAILED', 'RTO_INITIATED', 'RTO_IN_TRANSIT']),
          sql`${courierShipments.trackingId} IS NOT NULL`,
        ),
      )
      .orderBy(asc(sql`coalesce(${courierShipments.lastTrackedAt}, 'epoch'::timestamptz)`))
      .limit(limit);
  }
  /** Bookings stuck mid-flight; surfaced in the admin so none is forgotten. */
  listUncertain() {
    return this.db.select().from(courierShipments).where(eq(courierShipments.status, 'BOOKING_UNCERTAIN')).orderBy(desc(courierShipments.createdAt));
  }

  // ─── Attempts / documents / tracking ───────────────────────────────────────
  insertAttempt(v: typeof courierBookingAttempts.$inferInsert) {
    return this.db.insert(courierBookingAttempts).values(v);
  }
  listAttempts(shipmentId: string) {
    return this.db.select().from(courierBookingAttempts).where(eq(courierBookingAttempts.shipmentId, shipmentId)).orderBy(desc(courierBookingAttempts.createdAt));
  }

  async upsertDocument(v: typeof courierDocuments.$inferInsert) {
    const [row] = await this.db
      .insert(courierDocuments)
      .values(v)
      .onConflictDoUpdate({
        target: [courierDocuments.shipmentId, courierDocuments.type, courierDocuments.format],
        set: { r2Key: v.r2Key, sha256: v.sha256, sizeBytes: v.sizeBytes, updatedAt: new Date() },
      })
      .returning();
    return row;
  }
  listDocuments(shipmentId: string) {
    return this.db.select().from(courierDocuments).where(eq(courierDocuments.shipmentId, shipmentId)).orderBy(asc(courierDocuments.createdAt));
  }
  async getDocument(shipmentId: string, type: string, format?: string) {
    const [d] = await this.db
      .select()
      .from(courierDocuments)
      .where(and(eq(courierDocuments.shipmentId, shipmentId), eq(courierDocuments.type, type), format ? eq(courierDocuments.format, format) : undefined))
      .limit(1);
    return d ?? null;
  }

  /** Insert-only. Returns true when the event was new. */
  async insertTrackingEvent(v: typeof courierTrackingEvents.$inferInsert): Promise<boolean> {
    const rows = await this.db
      .insert(courierTrackingEvents)
      .values(v)
      .onConflictDoNothing({ target: [courierTrackingEvents.shipmentId, courierTrackingEvents.dedupeKey] })
      .returning({ id: courierTrackingEvents.id });
    return rows.length > 0;
  }
  listTrackingEvents(shipmentId: string) {
    return this.db.select().from(courierTrackingEvents).where(eq(courierTrackingEvents.shipmentId, shipmentId)).orderBy(desc(courierTrackingEvents.occurredAt));
  }

  // ─── Analytics / reconciliation ────────────────────────────────────────────
  /** Booked shipments in a window, for the analytics rollup (done in the service). */
  listForAnalytics(from: Date, to: Date) {
    return this.db
      .select()
      .from(courierShipments)
      .where(and(gte(courierShipments.createdAt, from), lte(courierShipments.createdAt, to), ne(courierShipments.status, 'FAILED')));
  }
  /** Delivered/closed but not yet invoiced, plus ones with an invoice, for reconciliation. */
  listForReconciliation(limit: number) {
    return this.db
      .select()
      .from(courierShipments)
      .where(or(eq(courierShipments.status, 'DELIVERED'), eq(courierShipments.status, 'RTO_DELIVERED'), sql`${courierShipments.invoicedTotal} IS NOT NULL`))
      .orderBy(desc(courierShipments.createdAt))
      .limit(limit);
  }
}
