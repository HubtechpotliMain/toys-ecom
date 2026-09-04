import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, gt, inArray, isNull, lt, or, sql } from 'drizzle-orm';
import {
  couponApplicability,
  couponUsage,
  coupons,
  createDatabase,
  marketingAbTests,
  marketingAbTestVariants,
  marketingAnalyticsDaily,
  marketingAutomationRuns,
  marketingAutomationSteps,
  marketingAutomationWorkflows,
  marketingCampaigns,
  marketingEvents,
  marketingSegmentMembers,
  marketingSegments,
  promotionBrands,
  promotionCategories,
  promotionCollections,
  promotionProducts,
  promotions,
} from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class MarketingRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  // ─── Coupons ───────────────────────────────────────────────────────────────

  findCouponByCode(code: string) {
    const now = new Date();
    return this.db.select().from(coupons).where(and(
      eq(coupons.code, code.toUpperCase()),
      eq(coupons.isActive, true),
      isNull(coupons.deletedAt),
      or(sql`${coupons.startsAt} IS NULL`, lt(coupons.startsAt, now)),
      or(sql`${coupons.expiresAt} IS NULL`, gt(coupons.expiresAt, now)),
    )).limit(1);
  }

  /** Code lookup ignoring active/window/soft-delete — for uniqueness checks (the DB unique index covers deleted rows too). */
  findCouponByCodeAnyState(code: string) {
    return this.db.select({ id: coupons.id, code: coupons.code }).from(coupons).where(eq(coupons.code, code.toUpperCase())).limit(1);
  }

  findCouponById(id: string) {
    return this.db.select().from(coupons).where(and(eq(coupons.id, id), isNull(coupons.deletedAt))).limit(1);
  }

  listCoupons(opts: { q?: string; limit?: number; offset?: number } = {}) {
    const conditions = [isNull(coupons.deletedAt)];
    if (opts.q) conditions.push(sql`${coupons.code} ILIKE ${'%' + opts.q + '%'}`);
    return this.db.select().from(coupons)
      .where(and(...conditions))
      .orderBy(desc(coupons.createdAt))
      .limit(opts.limit ?? 50)
      .offset(opts.offset ?? 0);
  }

  countCoupons(q?: string) {
    const conditions = [isNull(coupons.deletedAt)];
    if (q) conditions.push(sql`${coupons.code} ILIKE ${'%' + q + '%'}`);
    return this.db.select({ count: count() }).from(coupons).where(and(...conditions));
  }

  createCoupon(d: typeof coupons.$inferInsert) {
    return this.db.insert(coupons).values(d).returning();
  }

  updateCoupon(id: string, d: Partial<typeof coupons.$inferInsert>) {
    return this.db.update(coupons).set({ ...d, updatedAt: new Date() }).where(eq(coupons.id, id)).returning();
  }

  softDeleteCoupon(id: string, deletedBy?: string) {
    return this.db.update(coupons).set({ deletedAt: new Date(), deletedBy, updatedAt: new Date() }).where(eq(coupons.id, id)).returning();
  }

  incrementCouponUsage(id: string) {
    return this.db.update(coupons).set({ usageCount: sql`${coupons.usageCount} + 1` }).where(eq(coupons.id, id));
  }

  countUserCouponUsage(couponId: string, userId: string) {
    return this.db.select({ count: count() }).from(couponUsage).where(and(eq(couponUsage.couponId, couponId), eq(couponUsage.userId, userId)));
  }

  recordCouponUsage(d: typeof couponUsage.$inferInsert) {
    return this.db.insert(couponUsage).values(d);
  }

  /**
   * Ledger row + counter increment in ONE transaction, idempotent per
   * (coupon, order): a retried confirmation (Cashfree webhook and the
   * client-side verify both fire on success) inserts nothing the second time
   * — the partial unique index uq_coupon_usage_coupon_order (migration 0074)
   * turns it into a no-op — and therefore does not increment the counter
   * again either. Returns whether this call was the one that recorded it.
   */
  recordCouponUsageAtomic(d: { couponId: string; userId: string; orderId: string; discountAmount: string }) {
    return this.db.transaction(async (tx) => {
      const inserted = await tx
        .insert(couponUsage)
        .values(d)
        .onConflictDoNothing({
          target: [couponUsage.couponId, couponUsage.orderId],
          where: sql`${couponUsage.orderId} IS NOT NULL`,
        })
        .returning({ id: couponUsage.id });
      if (!inserted.length) return { recorded: false };
      await tx.update(coupons).set({ usageCount: sql`${coupons.usageCount} + 1`, updatedAt: new Date() }).where(eq(coupons.id, d.couponId));
      return { recorded: true };
    });
  }

  listCouponUsage(couponId: string, limit = 50) {
    return this.db.select().from(couponUsage).where(eq(couponUsage.couponId, couponId)).orderBy(desc(couponUsage.createdAt)).limit(limit);
  }

  getCouponApplicability(couponId: string) {
    return this.db.select().from(couponApplicability).where(eq(couponApplicability.couponId, couponId));
  }

  setCouponApplicability(couponId: string, items: Array<{ entityType: string; entityId: string }>) {
    return this.db.transaction(async (tx) => {
      await tx.delete(couponApplicability).where(eq(couponApplicability.couponId, couponId));
      if (items.length) {
        await tx.insert(couponApplicability).values(items.map((i) => ({ couponId, ...i })));
      }
    });
  }

  countUserOrders(userId: string) {
    return this.db.execute<{ count: number }>(sql`SELECT count(*)::int AS count FROM orders WHERE user_id = ${userId} AND status NOT IN ('cancelled', 'pending')`);
  }

  // ─── Promotions ────────────────────────────────────────────────────────────

  listActivePromotions(opts: { type?: string; limit?: number } = {}) {
    const now = new Date();
    const conditions = [
      eq(promotions.isActive, true),
      isNull(promotions.deletedAt),
      or(sql`${promotions.startsAt} IS NULL`, lt(promotions.startsAt, now)),
      or(sql`${promotions.endsAt} IS NULL`, gt(promotions.endsAt, now)),
    ];
    if (opts.type) conditions.push(eq(promotions.promotionType, opts.type));
    return this.db.select().from(promotions)
      .where(and(...conditions))
      .orderBy(asc(promotions.priority))
      .limit(opts.limit ?? 20);
  }

  findPromotionBySlug(slug: string) {
    return this.db.select().from(promotions).where(and(eq(promotions.slug, slug), isNull(promotions.deletedAt))).limit(1);
  }

  findPromotionById(id: string) {
    return this.db.select().from(promotions).where(and(eq(promotions.id, id), isNull(promotions.deletedAt))).limit(1);
  }

  listPromotions(opts: { q?: string; limit?: number; offset?: number } = {}) {
    const conditions = [isNull(promotions.deletedAt)];
    if (opts.q) conditions.push(or(sql`${promotions.name} ILIKE ${'%' + opts.q + '%'}`, sql`${promotions.slug} ILIKE ${'%' + opts.q + '%'}`)!);
    return this.db.select().from(promotions)
      .where(and(...conditions))
      .orderBy(desc(promotions.createdAt))
      .limit(opts.limit ?? 50)
      .offset(opts.offset ?? 0);
  }

  createPromotion(d: typeof promotions.$inferInsert) {
    return this.db.insert(promotions).values(d).returning();
  }

  updatePromotion(id: string, d: Partial<typeof promotions.$inferInsert>) {
    return this.db.update(promotions).set({ ...d, updatedAt: new Date() }).where(eq(promotions.id, id)).returning();
  }

  softDeletePromotion(id: string, deletedBy?: string) {
    return this.db.update(promotions).set({ deletedAt: new Date(), deletedBy, updatedAt: new Date() }).where(eq(promotions.id, id)).returning();
  }

  getPromotionProducts(promotionId: string) {
    return this.db.select().from(promotionProducts).where(eq(promotionProducts.promotionId, promotionId));
  }

  getPromotionCategories(promotionId: string) {
    return this.db.select().from(promotionCategories).where(eq(promotionCategories.promotionId, promotionId));
  }

  getPromotionBrands(promotionId: string) {
    return this.db.select().from(promotionBrands).where(eq(promotionBrands.promotionId, promotionId));
  }

  getPromotionCollections(promotionId: string) {
    return this.db.select().from(promotionCollections).where(eq(promotionCollections.promotionId, promotionId));
  }

  setPromotionProducts(promotionId: string, productIds: string[]) {
    return this.db.transaction(async (tx) => {
      await tx.delete(promotionProducts).where(eq(promotionProducts.promotionId, promotionId));
      if (productIds.length) {
        await tx.insert(promotionProducts).values(productIds.map((productId) => ({ promotionId, productId })));
      }
    });
  }

  // ─── Events ────────────────────────────────────────────────────────────────

  insertEvent(d: typeof marketingEvents.$inferInsert) {
    return this.db.insert(marketingEvents).values(d).returning();
  }

  findEventById(id: string) {
    return this.db.select().from(marketingEvents).where(eq(marketingEvents.id, id)).then(([r]) => r ?? null);
  }

  markEventProcessed(id: string) {
    return this.db.update(marketingEvents).set({ processedAt: new Date(), updatedAt: new Date() }).where(eq(marketingEvents.id, id));
  }

  recordConversion(data: {
    eventType: string;
    userId?: string | null;
    campaignId?: string | null;
    abTestId?: string | null;
    variantId?: string | null;
    revenue?: string;
    metadata?: Record<string, unknown>;
  }) {
    return this.insertEvent({
      eventType: data.eventType,
      userId: data.userId ?? null,
      payload: {
        campaignId: data.campaignId,
        abTestId: data.abTestId,
        variantId: data.variantId,
        revenue: data.revenue,
        ...data.metadata,
      },
      processedAt: new Date(),
    });
  }

  async getConversionSummary(days = 30) {
    const since = new Date(Date.now() - days * 86400000);
    const rows = await this.db.select({
      eventType: marketingEvents.eventType,
      count: count(),
    }).from(marketingEvents)
      .where(and(
        gt(marketingEvents.createdAt, since),
        sql`${marketingEvents.eventType} IN ('order.placed', 'order.delivered', 'campaign.converted', 'coupon.applied')`,
      ))
      .groupBy(marketingEvents.eventType);
    return rows;
  }

  findUserById(userId: string) {
    return this.db.execute<{ id: string; firstName: string | null; phone: string | null; email: string }>(
      sql`SELECT id, first_name AS "firstName", phone, email FROM users WHERE id = ${userId} LIMIT 1`,
    ).then((r) => (r as unknown as Array<{ id: string; firstName: string | null; phone: string | null; email: string }>)[0] ?? null);
  }

  // ─── Segments ──────────────────────────────────────────────────────────────

  listSegments() {
    return this.db.select().from(marketingSegments).where(and(isNull(marketingSegments.deletedAt), eq(marketingSegments.isActive, true)));
  }

  findSegmentBySlug(slug: string) {
    return this.db.select().from(marketingSegments)
      .where(and(eq(marketingSegments.slug, slug), isNull(marketingSegments.deletedAt)))
      .then(([r]) => r ?? null);
  }

  createSegment(d: typeof marketingSegments.$inferInsert) {
    return this.db.insert(marketingSegments).values(d).returning();
  }

  updateSegment(id: string, d: Partial<typeof marketingSegments.$inferInsert>) {
    return this.db.update(marketingSegments).set({ ...d, updatedAt: new Date() }).where(eq(marketingSegments.id, id));
  }

  addSegmentMember(segmentId: string, userId: string) {
    return this.db.insert(marketingSegmentMembers).values({ segmentId, userId })
      .onConflictDoNothing()
      .then(async () => {
        const [c] = await this.db.select({ count: count() }).from(marketingSegmentMembers).where(eq(marketingSegmentMembers.segmentId, segmentId));
        await this.updateSegment(segmentId, { memberCount: Number(c?.count ?? 0) } as never);
      });
  }

  countSegmentMembers(segmentId: string) {
    return this.db.select({ count: count() }).from(marketingSegmentMembers).where(eq(marketingSegmentMembers.segmentId, segmentId))
      .then(([r]) => Number(r?.count ?? 0));
  }

  // ─── Automation ────────────────────────────────────────────────────────────

  findActiveWorkflowsByTrigger(triggerEvent: string) {
    return this.db.select().from(marketingAutomationWorkflows).where(and(
      eq(marketingAutomationWorkflows.triggerEvent, triggerEvent),
      eq(marketingAutomationWorkflows.isActive, true),
      isNull(marketingAutomationWorkflows.deletedAt),
    ));
  }

  findWorkflowSteps(workflowId: string) {
    return this.db.select().from(marketingAutomationSteps)
      .where(eq(marketingAutomationSteps.workflowId, workflowId))
      .orderBy(asc(marketingAutomationSteps.sortOrder));
  }

  createAutomationRun(d: typeof marketingAutomationRuns.$inferInsert) {
    return this.db.insert(marketingAutomationRuns).values(d).returning();
  }

  updateAutomationRun(id: string, d: Partial<typeof marketingAutomationRuns.$inferInsert>) {
    return this.db.update(marketingAutomationRuns).set({ ...d, updatedAt: new Date() }).where(eq(marketingAutomationRuns.id, id));
  }

  listAutomationWorkflows() {
    return this.db.select().from(marketingAutomationWorkflows).where(isNull(marketingAutomationWorkflows.deletedAt));
  }

  // ─── Cart abandonment ──────────────────────────────────────────────────────

  findCartForAbandonment(cartId: string) {
    return this.db.execute<{ itemCount: number; subtotal: string }>(sql`
      SELECT
        COALESCE(SUM(ci.quantity), 0)::int AS "itemCount",
        COALESCE(SUM(ci.quantity * pv.price::numeric), 0)::text AS subtotal
      FROM carts c
      LEFT JOIN cart_items ci ON ci.cart_id = c.id
      LEFT JOIN product_variants pv ON pv.id = ci.variant_id
      WHERE c.id = ${cartId}
      GROUP BY c.id
    `).then((r) => (r as unknown as Array<{ itemCount: number; subtotal: string }>)[0] ?? null);
  }

  hasRecentOrder(userId: string, hours = 24) {
    return this.db.execute<{ count: number }>(sql`
      SELECT count(*)::int AS count FROM orders
      WHERE user_id = ${userId} AND created_at > NOW() - (${String(hours)} || ' hours')::interval
    `).then((r) => ((r as unknown as Array<{ count: number }>)[0]?.count ?? 0) > 0);
  }

  // ─── Analytics ─────────────────────────────────────────────────────────────

  async getAnalyticsDashboard(days = 30) {
    const since = new Date(Date.now() - days * 86400000);

    const [eventStats] = await this.db.select({ total: count() }).from(marketingEvents).where(gt(marketingEvents.createdAt, since));
    const [processedStats] = await this.db.select({ total: count() }).from(marketingEvents)
      .where(and(gt(marketingEvents.createdAt, since), sql`${marketingEvents.processedAt} IS NOT NULL`));

    const conversions = await this.getConversionSummary(days);

    const [couponStats] = await this.db.select({
      usage: count(),
      discount: sql<string>`COALESCE(SUM(${couponUsage.discountAmount}), 0)`,
    }).from(couponUsage).where(gt(couponUsage.createdAt, since));

    const eventBreakdown = await this.db.select({
      eventType: marketingEvents.eventType,
      count: count(),
    }).from(marketingEvents)
      .where(gt(marketingEvents.createdAt, since))
      .groupBy(marketingEvents.eventType)
      .orderBy(desc(count()));

    return {
      period: { days, since: since.toISOString() },
      events: { total: Number(eventStats?.total ?? 0), processed: Number(processedStats?.total ?? 0) },
      conversions,
      coupons: { usage: Number(couponStats?.usage ?? 0), totalDiscount: couponStats?.discount ?? '0' },
      eventBreakdown,
    };
  }

  async upsertAnalyticsDaily(date: Date, metricType: string, entityType: string | null, entityId: string | null, value: string, increment = 1) {
    const dayStart = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    await this.db.execute(sql`
      INSERT INTO marketing_analytics_daily (date, metric_type, entity_type, entity_id, value, count)
      VALUES (${dayStart}, ${metricType}, ${entityType}, ${entityId}, ${value}, ${increment})
      ON CONFLICT (date, metric_type, entity_type, entity_id)
      DO UPDATE SET value = marketing_analytics_daily.value + EXCLUDED.value::numeric,
                    count = marketing_analytics_daily.count + 1,
                    updated_at = NOW()
    `);
  }

  // ─── A/B Tests ─────────────────────────────────────────────────────────────

  listAbTests() {
    return this.db.select().from(marketingAbTests).where(isNull(marketingAbTests.deletedAt));
  }

  findAbTestBySlug(slug: string) {
    return this.db.select().from(marketingAbTests)
      .where(and(eq(marketingAbTests.slug, slug), isNull(marketingAbTests.deletedAt)))
      .then(([r]) => r ?? null);
  }

  getAbTestVariants(testId: string) {
    return this.db.select().from(marketingAbTestVariants).where(eq(marketingAbTestVariants.testId, testId));
  }

  async recordAbImpression(variantId: string) {
    await this.db.update(marketingAbTestVariants)
      .set({ impressions: sql`${marketingAbTestVariants.impressions} + 1`, updatedAt: new Date() })
      .where(eq(marketingAbTestVariants.id, variantId));
  }

  async recordAbConversion(variantId: string) {
    await this.db.update(marketingAbTestVariants)
      .set({ conversions: sql`${marketingAbTestVariants.conversions} + 1`, updatedAt: new Date() })
      .where(eq(marketingAbTestVariants.id, variantId));
  }

  // ─── Overview stats ────────────────────────────────────────────────────────

  async getOverviewStats() {
    const [couponStats] = await this.db.select({
      total: count(),
      active: sql<number>`count(*) FILTER (WHERE ${coupons.isActive} = true AND ${coupons.deletedAt} IS NULL)`,
    }).from(coupons).where(isNull(coupons.deletedAt));

    const [promoStats] = await this.db.select({
      total: count(),
      active: sql<number>`count(*) FILTER (WHERE ${promotions.isActive} = true AND ${promotions.deletedAt} IS NULL)`,
    }).from(promotions).where(isNull(promotions.deletedAt));

    const [campaignStats] = await this.db.select({ total: count() }).from(marketingCampaigns).where(isNull(marketingCampaigns.deletedAt));
    const [segmentStats] = await this.db.select({ total: count() }).from(marketingSegments).where(isNull(marketingSegments.deletedAt));
    const [workflowStats] = await this.db.select({ total: count() }).from(marketingAutomationWorkflows).where(isNull(marketingAutomationWorkflows.deletedAt));

    const [usageStats] = await this.db.select({
      totalUsage: count(),
      totalDiscount: sql<string>`COALESCE(SUM(${couponUsage.discountAmount}), 0)`,
    }).from(couponUsage);

    return {
      coupons: { total: Number(couponStats?.total ?? 0), active: Number(couponStats?.active ?? 0) },
      promotions: { total: Number(promoStats?.total ?? 0), active: Number(promoStats?.active ?? 0) },
      campaigns: { total: Number(campaignStats?.total ?? 0) },
      segments: { total: Number(segmentStats?.total ?? 0) },
      automations: { total: Number(workflowStats?.total ?? 0) },
      couponUsage: { total: Number(usageStats?.totalUsage ?? 0), totalDiscount: usageStats?.totalDiscount ?? '0' },
    };
  }
}
