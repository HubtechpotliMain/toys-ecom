import { Inject, Injectable } from '@nestjs/common';
import { and, asc, desc, eq, gte, ilike, inArray, lte, or, sql } from 'drizzle-orm';
import { createDatabase, orderItems, orderStatusHistory, orders, productImages, productVariants, products, users, type DbTransaction } from '@repo/database';
import { DRIZZLE } from '../../common/constants';

export interface OrderListQuery {
  status?: string;
  paymentStatus?: string;
  paymentMethod?: string;
  fulfillmentStatus?: string;
  warehouseId?: string;
  channel?: string;
  search?: string;
  sort?: 'newest' | 'oldest' | 'total_asc' | 'total_desc';
  page?: number;
  limit?: number;
  fromDate?: string;
  toDate?: string;
}

@Injectable()
export class OrdersRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  create(d: typeof orders.$inferInsert, tx?: DbTransaction) { return (tx ?? this.db).insert(orders).values(d).returning(); }
  addItems(items: (typeof orderItems.$inferInsert)[], tx?: DbTransaction) { return (tx ?? this.db).insert(orderItems).values(items).returning(); }
  findById(id: string) { return this.db.select().from(orders).where(eq(orders.id, id)).limit(1); }
  findByNumber(num: string) { return this.db.select().from(orders).where(eq(orders.orderNumber, num)).limit(1); }
  /** Case-insensitive exact match — for the public guest-tracking lookup,
   * where a customer may type the order number in a different case than it
   * was generated with. `ilike` with no `%` wildcards is an exact match, just
   * case-insensitive, not a substring search. */
  findByNumberInsensitive(num: string) { return this.db.select().from(orders).where(ilike(orders.orderNumber, num)).limit(1); }
  findByIdempotency(key: string, tx?: DbTransaction) { return (tx ?? this.db).select().from(orders).where(eq(orders.idempotencyKey, key)).limit(1); }

  listByUser(userId: string, limit: number, offset: number, query: OrderListQuery = {}) {
    const conditions = [eq(orders.userId, userId)];
    if (query.status) conditions.push(eq(orders.status, query.status));
    if (query.search) conditions.push(ilike(orders.orderNumber, `%${query.search}%`));
    const orderBy = query.sort === 'oldest' ? asc(orders.createdAt) : desc(orders.createdAt);
    return this.db
      .select()
      .from(orders)
      .where(and(...conditions))
      .orderBy(orderBy)
      .limit(limit)
      .offset(offset);
  }

  countByUser(userId: string, status?: string) {
    const conditions = [eq(orders.userId, userId)];
    if (status) conditions.push(eq(orders.status, status));
    return this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(orders)
      .where(and(...conditions));
  }

  private buildAdminConditions(query: OrderListQuery) {
    const conditions = [];
    if (query.status) conditions.push(eq(orders.status, query.status));
    if (query.paymentStatus) conditions.push(eq(orders.paymentStatus, query.paymentStatus));
    if (query.paymentMethod) conditions.push(eq(orders.paymentMethod, query.paymentMethod));
    if (query.fulfillmentStatus) conditions.push(eq(orders.fulfillmentStatus, query.fulfillmentStatus));
    if (query.warehouseId) conditions.push(eq(orders.warehouseId, query.warehouseId));
    if (query.channel) conditions.push(eq(orders.channel, query.channel));
    if (query.fromDate) conditions.push(gte(orders.createdAt, new Date(query.fromDate)));
    if (query.toDate) conditions.push(lte(orders.createdAt, new Date(query.toDate)));
    if (query.search) {
      const raw = query.search.trim();
      const q = `%${raw}%`;
      const prefix = `${raw}%`;
      // Prefer prefix match on order number for faster index use when searching IDs.
      conditions.push(
        or(
          ilike(orders.orderNumber, prefix),
          ilike(orders.orderNumber, q),
          ilike(orders.guestPhone, q),
          ilike(users.email, q),
          ilike(users.phone, q),
          ilike(users.firstName, q),
          ilike(users.lastName, q),
        ),
      );
    }
    return conditions;
  }

  async listAdmin(query: OrderListQuery = {}) {
    const page = query.page ?? 1;
    const limit = Math.min(query.limit ?? 20, 100);
    const offset = (page - 1) * limit;
    const conditions = this.buildAdminConditions(query);
    const whereClause = conditions.length ? and(...conditions) : undefined;
    const orderBy =
      query.sort === 'oldest'
        ? asc(orders.createdAt)
        : query.sort === 'total_asc'
          ? asc(orders.totalAmount)
          : query.sort === 'total_desc'
            ? desc(orders.totalAmount)
            : desc(orders.createdAt);

    const rows = await this.db
      .select({
        id: orders.id,
        orderNumber: orders.orderNumber,
        status: orders.status,
        paymentStatus: orders.paymentStatus,
        fulfillmentStatus: orders.fulfillmentStatus,
        paymentMethod: orders.paymentMethod,
        totalAmount: orders.totalAmount,
        warehouseId: orders.warehouseId,
        channel: orders.channel,
        createdAt: orders.createdAt,
        guestPhone: orders.guestPhone,
        userId: orders.userId,
        customerFirstName: users.firstName,
        customerLastName: users.lastName,
        customerEmail: users.email,
        customerPhone: users.phone,
        itemCount: sql<number>`(select count(*)::int from order_items where order_items.order_id = ${orders.id})`,
      })
      .from(orders)
      .leftJoin(users, eq(orders.userId, users.id))
      .where(whereClause)
      .orderBy(orderBy)
      .limit(limit)
      .offset(offset);

    const [countRow] = await this.db
      .select({ count: sql<number>`count(*)::int` })
      .from(orders)
      .leftJoin(users, eq(orders.userId, users.id))
      .where(whereClause);

    return { rows, total: countRow?.count ?? 0, page, limit };
  }

  getDashboardSummary() {
    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    return this.db
      .select({
        totalOrders: sql<number>`count(*)::int`,
        todayOrders: sql<number>`count(*) filter (where ${orders.createdAt} >= ${todayStart})::int`,
        pendingOrders: sql<number>`count(*) filter (where ${orders.status} = 'pending')::int`,
        confirmedOrders: sql<number>`count(*) filter (where ${orders.status} = 'confirmed')::int`,
        processingOrders: sql<number>`count(*) filter (where ${orders.status} in ('processing', 'packed', 'ready_to_ship'))::int`,
        shippedOrders: sql<number>`count(*) filter (where ${orders.status} in ('shipped', 'out_for_delivery'))::int`,
        failedPayments: sql<number>`count(*) filter (where ${orders.paymentStatus} = 'failed')::int`,
        codOrders: sql<number>`count(*) filter (where ${orders.paymentMethod} = 'cod')::int`,
        todayRevenue: sql<string>`coalesce(sum(${orders.totalAmount}) filter (where ${orders.createdAt} >= ${todayStart} and ${orders.paymentStatus} in ('captured', 'pending') and ${orders.status} not in ('cancelled', 'failed')), 0)`,
      })
      .from(orders);
  }

  listAll(limit: number, offset: number) {
    return this.db.select().from(orders).orderBy(desc(orders.createdAt)).limit(limit).offset(offset);
  }

  async getItems(orderId: string) {
    const rows = await this.db.select().from(orderItems).where(eq(orderItems.orderId, orderId));
    return this.enrichItemsWithMedia(rows);
  }

  /** Batch equivalent of getItems for a page of orders (order list / order-card
   * previews) — one query per table regardless of how many orders are in the
   * page, instead of N+1 lookups. */
  async getItemsForOrders(orderIds: string[]) {
    if (!orderIds.length) return [];
    const rows = await this.db.select().from(orderItems).where(inArray(orderItems.orderId, orderIds));
    return this.enrichItemsWithMedia(rows);
  }

  /**
   * order_items stores the product name/SKU as a point-in-time snapshot (so
   * historical orders read correctly even after a product is renamed or
   * deleted) but was never given its own image column — there's no
   * "imageUrl" anywhere on the row. The frontend order list/detail pages
   * have always had an `imageUrl` field in their types but it silently
   * resolved to undefined at runtime, which is why order cards showed no
   * product thumbnail. Joins through the real variantId FK (never denormalized,
   * so it can't go stale) to the product's current primary image and slug.
   */
  private async enrichItemsWithMedia<T extends { variantId: string }>(rows: T[]) {
    if (!rows.length) return rows.map((r) => ({ ...r, imageUrl: null as string | null, productSlug: null as string | null }));

    const variantIds = [...new Set(rows.map((r) => r.variantId))];
    const variantProductRows = await this.db
      .select({ variantId: productVariants.id, productId: productVariants.productId, slug: products.slug })
      .from(productVariants)
      .innerJoin(products, eq(productVariants.productId, products.id))
      .where(inArray(productVariants.id, variantIds));
    const variantToProduct = new Map(variantProductRows.map((v) => [v.variantId, v]));

    const productIds = [...new Set(variantProductRows.map((v) => v.productId))];
    const images = productIds.length
      ? await this.db
          .select({ productId: productImages.productId, url: productImages.url, sortOrder: productImages.sortOrder })
          .from(productImages)
          .where(inArray(productImages.productId, productIds))
      : [];
    const primaryImageByProduct = new Map<string, { url: string; sortOrder: number }>();
    for (const img of images) {
      const current = primaryImageByProduct.get(img.productId);
      if (!current || img.sortOrder < current.sortOrder) primaryImageByProduct.set(img.productId, img);
    }

    return rows.map((r) => {
      const vp = variantToProduct.get(r.variantId);
      const image = vp ? primaryImageByProduct.get(vp.productId) : undefined;
      return {
        ...r,
        imageUrl: image?.url ?? null,
        productSlug: vp?.slug ?? null,
      };
    });
  }
  update(id: string, d: Partial<typeof orders.$inferInsert>, tx?: DbTransaction) {
    return (tx ?? this.db).update(orders).set({ ...d, updatedAt: new Date() }).where(eq(orders.id, id)).returning();
  }
  /**
   * Atomically claims payment-capture for an order: sets paymentStatus to
   * 'captured' ONLY if it isn't already, in a single UPDATE. Postgres
   * serializes concurrent UPDATEs against the same row (the second waits for
   * the first to commit, then re-evaluates the WHERE clause), so exactly one
   * caller ever gets a non-empty result back even if two payment-confirmation
   * paths (e.g. the webhook and the client polling callback) race. Callers
   * MUST treat an empty result as "someone else already captured this order"
   * and skip inventory-commit / notification / loyalty side effects.
   */
  /**
   * Atomically claims a payment capture for an order.
   *
   * Sets BOTH `payment_status` and `status` in the same conditional UPDATE.
   * They used to be split: this claim flipped only the payment status, and a
   * later lifecycle transition moved the order to `confirmed`. That transition
   * rejected `failed -> confirmed`, so a shopper who retried after a failed or
   * abandoned attempt paid successfully and then got a 500 — with the order
   * left as `paymentStatus: captured, status: failed`, which every later
   * confirmation attempt (webhook retries included) treated as already done.
   *
   * Only `pending` and `failed` orders are payable. A capture that lands on any
   * other state (a cancelled order, say) returns no row so the caller can flag
   * it for a refund instead of silently fulfilling it.
   */
  claimPaymentCapture(id: string, tx?: DbTransaction) {
    return (tx ?? this.db)
      .update(orders)
      .set({ paymentStatus: 'captured', status: 'confirmed', updatedAt: new Date() })
      .where(
        and(
          eq(orders.id, id),
          sql`${orders.paymentStatus} != 'captured'`,
          inArray(orders.status, ['pending', 'failed']),
        ),
      )
      .returning();
  }
  /**
   * Binds an unpaid order to a payment method and its COD handling fee in one
   * conditional UPDATE. The stored fee is swapped for the new one inside
   * `total_amount`, so the order total is never recomputed from anything else
   * and repeated or concurrent calls are idempotent. Captured or closed orders
   * are never touched — returns [] for them.
   */
  applyPaymentMethodCharges(
    id: string,
    paymentMethod: 'online' | 'cod',
    codFee: number,
    opts: { onlyIfMethod?: 'online' | 'cod'; tx?: DbTransaction } = {},
  ) {
    const fee = codFee.toFixed(2);
    return (opts.tx ?? this.db)
      .update(orders)
      .set({
        paymentMethod,
        codFee: fee,
        totalAmount: sql`${orders.totalAmount} - ${orders.codFee} + ${fee}::numeric`,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(orders.id, id),
          sql`${orders.paymentStatus} != 'captured'`,
          inArray(orders.status, ['pending', 'failed']),
          // Lets a caller act only on an order still bound the way it expects,
          // so a concurrent switch to the other method is never overwritten.
          ...(opts.onlyIfMethod ? [eq(orders.paymentMethod, opts.onlyIfMethod)] : []),
        ),
      )
      .returning();
  }
  updateItemsReserved(orderId: string) {
    return this.db
      .update(orderItems)
      .set({ reservedQuantity: sql`${orderItems.quantity}`, updatedAt: new Date() })
      .where(eq(orderItems.orderId, orderId));
  }
  clearItemsReserved(orderId: string) {
    return this.db
      .update(orderItems)
      .set({ reservedQuantity: 0, updatedAt: new Date() })
      .where(eq(orderItems.orderId, orderId));
  }

  markItemsShipped(orderId: string) {
    return this.db
      .update(orderItems)
      .set({
        shippedQuantity: sql`${orderItems.quantity}`,
        reservedQuantity: 0,
        updatedAt: new Date(),
      })
      .where(eq(orderItems.orderId, orderId));
  }
  getVariant(id: string) {
    return this.db
      .select({ variant: productVariants, product: products })
      .from(productVariants)
      .innerJoin(products, eq(productVariants.productId, products.id))
      .where(eq(productVariants.id, id))
      .limit(1);
  }
  getVariants(ids: string[]) {
    if (!ids.length) return Promise.resolve([]);
    return this.db
      .select({ variant: productVariants, product: products })
      .from(productVariants)
      .innerJoin(products, eq(productVariants.productId, products.id))
      .where(inArray(productVariants.id, ids));
  }

  countAll() {
    return this.db.select({ count: sql<number>`count(*)::int` }).from(orders);
  }

  /**
   * Atomically allocates the next order sequence number from the `order_number_seq` Postgres
   * sequence (see migration 0067). nextval() is safe under concurrent transactions — unlike the
   * previous "SELECT count(*) + 1" approach, two simultaneous checkouts can never be assigned
   * the same value.
   */
  async nextOrderSequence(tx?: DbTransaction): Promise<number> {
    const rows = (await (tx ?? this.db).execute(
      sql`SELECT nextval('order_number_seq') AS val`,
    )) as unknown as Array<{ val: string }>;
    const row = Array.isArray(rows) ? rows[0] : undefined;
    return Number(row?.val ?? 0);
  }
  addStatusHistory(d: typeof orderStatusHistory.$inferInsert, tx?: DbTransaction) {
    return (tx ?? this.db).insert(orderStatusHistory).values(d).returning();
  }
  getStatusHistory(orderId: string) {
    return this.db
      .select()
      .from(orderStatusHistory)
      .where(eq(orderStatusHistory.orderId, orderId))
      .orderBy(desc(orderStatusHistory.createdAt));
  }

  findCustomer(userId: string) {
    return this.db.select().from(users).where(eq(users.id, userId)).limit(1);
  }

  findByIds(ids: string[]) {
    if (!ids.length) return Promise.resolve([]);
    return this.db
      .select({
        id: orders.id,
        orderNumber: orders.orderNumber,
        status: orders.status,
        paymentStatus: orders.paymentStatus,
        fulfillmentStatus: orders.fulfillmentStatus,
        paymentMethod: orders.paymentMethod,
        totalAmount: orders.totalAmount,
        warehouseId: orders.warehouseId,
        channel: orders.channel,
        createdAt: orders.createdAt,
        guestPhone: orders.guestPhone,
        customerFirstName: users.firstName,
        customerLastName: users.lastName,
        customerEmail: users.email,
        customerPhone: users.phone,
      })
      .from(orders)
      .leftJoin(users, eq(orders.userId, users.id))
      .where(inArray(orders.id, ids));
  }

  async listForExport(query: OrderListQuery = {}, max = 2000) {
    const conditions = this.buildAdminConditions(query);
    const whereClause = conditions.length ? and(...conditions) : undefined;
    return this.db
      .select({
        id: orders.id,
        orderNumber: orders.orderNumber,
        status: orders.status,
        paymentStatus: orders.paymentStatus,
        fulfillmentStatus: orders.fulfillmentStatus,
        paymentMethod: orders.paymentMethod,
        totalAmount: orders.totalAmount,
        warehouseId: orders.warehouseId,
        channel: orders.channel,
        createdAt: orders.createdAt,
        guestPhone: orders.guestPhone,
        customerFirstName: users.firstName,
        customerLastName: users.lastName,
        customerEmail: users.email,
        customerPhone: users.phone,
      })
      .from(orders)
      .leftJoin(users, eq(orders.userId, users.id))
      .where(whereClause)
      .orderBy(desc(orders.createdAt))
      .limit(Math.min(max, 5000));
  }
}
