import { Inject, Injectable } from '@nestjs/common';
import { and, asc, count, desc, eq, gte, sql } from 'drizzle-orm';
import {
  createDatabase,
  cxBrowsingHistory,
  cxCompareItems,
  cxCompareSessions,
  cxConsentAudit,
  cxCustomerProfiles,
  cxEvents,
  cxExperienceRules,
  cxGiftFinderSessions,
  cxRecentSearches,
  cxRecommendationClicks,
  cxRecommendationDaily,
  cxRecommendationImpressions,
  cxSavedFilters,
  cxSmartCollections,
  customerPreferences,
  loyaltyPoints,
  orders,
  orderItems,
  wishlists,
  wishlistItems,
} from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class CxRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() {
    return this.drizzle.db;
  }

  // ─── Profiles ──────────────────────────────────────────────────────────────

  findProfileByUser(userId: string) {
    return this.db.select().from(cxCustomerProfiles).where(eq(cxCustomerProfiles.userId, userId)).limit(1);
  }

  findProfileByGuest(guestId: string) {
    return this.db.select().from(cxCustomerProfiles).where(eq(cxCustomerProfiles.guestId, guestId)).limit(1);
  }

  async upsertProfile(data: {
    userId?: string;
    guestId?: string;
    preferredCategoryIds?: string[];
    preferredBrandIds?: string[];
    ageGroups?: string[];
    favoriteThemes?: string[];
    priceMin?: string | null;
    priceMax?: string | null;
    language?: string;
    currency?: string;
    region?: string | null;
    loyaltyTier?: string;
    engagementScore?: number;
    personalizationScore?: number;
    consentPersonalization?: boolean;
    consentAnalytics?: boolean;
    consentMarketing?: boolean;
    lastActiveAt?: Date;
    metadata?: Record<string, unknown>;
  }) {
    const existing = data.userId
      ? await this.findProfileByUser(data.userId)
      : data.guestId
        ? await this.findProfileByGuest(data.guestId)
        : [];

    if (existing[0]) {
      return this.db
        .update(cxCustomerProfiles)
        .set({
          preferredCategoryIds: data.preferredCategoryIds ?? existing[0].preferredCategoryIds,
          preferredBrandIds: data.preferredBrandIds ?? existing[0].preferredBrandIds,
          ageGroups: data.ageGroups ?? existing[0].ageGroups,
          favoriteThemes: data.favoriteThemes ?? existing[0].favoriteThemes,
          priceMin: data.priceMin !== undefined ? data.priceMin : existing[0].priceMin,
          priceMax: data.priceMax !== undefined ? data.priceMax : existing[0].priceMax,
          language: data.language ?? existing[0].language,
          currency: data.currency ?? existing[0].currency,
          region: data.region !== undefined ? data.region : existing[0].region,
          loyaltyTier: data.loyaltyTier ?? existing[0].loyaltyTier,
          engagementScore: data.engagementScore ?? existing[0].engagementScore,
          personalizationScore: data.personalizationScore ?? existing[0].personalizationScore,
          consentPersonalization: data.consentPersonalization ?? existing[0].consentPersonalization,
          consentAnalytics: data.consentAnalytics ?? existing[0].consentAnalytics,
          consentMarketing: data.consentMarketing ?? existing[0].consentMarketing,
          lastActiveAt: data.lastActiveAt ?? new Date(),
          metadata: data.metadata ?? existing[0].metadata,
          updatedAt: new Date(),
          ...(data.userId && !existing[0].userId ? { userId: data.userId } : {}),
        })
        .where(eq(cxCustomerProfiles.id, existing[0].id))
        .returning();
    }

    return this.db
      .insert(cxCustomerProfiles)
      .values({
        userId: data.userId ?? null,
        guestId: data.guestId ?? null,
        preferredCategoryIds: data.preferredCategoryIds ?? [],
        preferredBrandIds: data.preferredBrandIds ?? [],
        ageGroups: data.ageGroups ?? [],
        favoriteThemes: data.favoriteThemes ?? [],
        priceMin: data.priceMin ?? null,
        priceMax: data.priceMax ?? null,
        language: data.language ?? 'en',
        currency: data.currency ?? 'INR',
        region: data.region ?? null,
        loyaltyTier: data.loyaltyTier ?? 'bronze',
        engagementScore: data.engagementScore ?? 0,
        personalizationScore: data.personalizationScore ?? 0,
        consentPersonalization: data.consentPersonalization ?? true,
        consentAnalytics: data.consentAnalytics ?? true,
        consentMarketing: data.consentMarketing ?? false,
        lastActiveAt: data.lastActiveAt ?? new Date(),
        metadata: data.metadata ?? {},
      })
      .returning();
  }

  bumpEngagement(profileId: string, delta: number) {
    return this.db
      .update(cxCustomerProfiles)
      .set({
        engagementScore: sql`LEAST(1000, GREATEST(0, ${cxCustomerProfiles.engagementScore} + ${delta}))`,
        lastActiveAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(cxCustomerProfiles.id, profileId))
      .returning();
  }

  // ─── Preferences (extends customer_preferences) ────────────────────────────

  findPreferences(userId: string) {
    return this.db.select().from(customerPreferences).where(eq(customerPreferences.userId, userId)).limit(1);
  }

  async upsertPreferences(userId: string, patch: Record<string, unknown>) {
    const [existing] = await this.findPreferences(userId);
    if (existing) {
      return this.db
        .update(customerPreferences)
        .set({ ...patch, updatedAt: new Date() } as never)
        .where(eq(customerPreferences.userId, userId))
        .returning();
    }
    return this.db.insert(customerPreferences).values({ userId, ...patch } as never).returning();
  }

  // ─── Browsing / searches ───────────────────────────────────────────────────

  insertBrowse(row: {
    userId?: string | null;
    guestId?: string | null;
    entityType: string;
    entityId: string;
    entitySlug?: string | null;
    label?: string | null;
    metadata?: Record<string, unknown>;
  }) {
    return this.db.insert(cxBrowsingHistory).values({
      userId: row.userId ?? null,
      guestId: row.guestId ?? null,
      entityType: row.entityType,
      entityId: row.entityId,
      entitySlug: row.entitySlug ?? null,
      label: row.label ?? null,
      metadata: row.metadata ?? {},
    }).returning();
  }

  listBrowse(opts: { userId?: string; guestId?: string; entityType?: string; limit?: number }) {
    const conds = [];
    if (opts.userId) conds.push(eq(cxBrowsingHistory.userId, opts.userId));
    else if (opts.guestId) conds.push(eq(cxBrowsingHistory.guestId, opts.guestId));
    if (opts.entityType) conds.push(eq(cxBrowsingHistory.entityType, opts.entityType));
    if (!conds.length) return Promise.resolve([]);
    return this.db
      .select()
      .from(cxBrowsingHistory)
      .where(and(...conds))
      .orderBy(desc(cxBrowsingHistory.viewedAt))
      .limit(opts.limit ?? 50);
  }

  insertSearch(row: {
    userId?: string | null;
    guestId?: string | null;
    query: string;
    resultCount?: number | null;
  }) {
    return this.db.insert(cxRecentSearches).values({
      userId: row.userId ?? null,
      guestId: row.guestId ?? null,
      query: row.query,
      resultCount: row.resultCount ?? null,
    }).returning();
  }

  listSearches(opts: { userId?: string; guestId?: string; limit?: number }) {
    const conds = [];
    if (opts.userId) conds.push(eq(cxRecentSearches.userId, opts.userId));
    else if (opts.guestId) conds.push(eq(cxRecentSearches.guestId, opts.guestId));
    if (!conds.length) return Promise.resolve([]);
    return this.db
      .select()
      .from(cxRecentSearches)
      .where(and(...conds))
      .orderBy(desc(cxRecentSearches.searchedAt))
      .limit(opts.limit ?? 20);
  }

  // ─── Compare ───────────────────────────────────────────────────────────────

  findCompareSession(opts: { userId?: string; guestId?: string }) {
    const conds = [];
    if (opts.userId) conds.push(eq(cxCompareSessions.userId, opts.userId));
    else if (opts.guestId) conds.push(eq(cxCompareSessions.guestId, opts.guestId));
    if (!conds.length) return Promise.resolve([]);
    return this.db
      .select()
      .from(cxCompareSessions)
      .where(and(...conds))
      .orderBy(desc(cxCompareSessions.updatedAt))
      .limit(1);
  }

  createCompareSession(opts: { userId?: string; guestId?: string; shareToken?: string }) {
    return this.db
      .insert(cxCompareSessions)
      .values({
        userId: opts.userId ?? null,
        guestId: opts.guestId ?? null,
        shareToken: opts.shareToken ?? null,
      })
      .returning();
  }

  listCompareItems(sessionId: string) {
    return this.db
      .select()
      .from(cxCompareItems)
      .where(eq(cxCompareItems.sessionId, sessionId))
      .orderBy(asc(cxCompareItems.sortOrder));
  }

  addCompareItem(sessionId: string, productId: string, sortOrder: number) {
    return this.db
      .insert(cxCompareItems)
      .values({ sessionId, productId, sortOrder })
      .onConflictDoNothing()
      .returning();
  }

  removeCompareItem(sessionId: string, productId: string) {
    return this.db
      .delete(cxCompareItems)
      .where(and(eq(cxCompareItems.sessionId, sessionId), eq(cxCompareItems.productId, productId)));
  }

  clearCompareItems(sessionId: string) {
    return this.db.delete(cxCompareItems).where(eq(cxCompareItems.sessionId, sessionId));
  }

  touchCompareSession(sessionId: string) {
    return this.db
      .update(cxCompareSessions)
      .set({ updatedAt: new Date() })
      .where(eq(cxCompareSessions.id, sessionId));
  }

  // ─── Saved filters ─────────────────────────────────────────────────────────

  listSavedFilters(userId: string) {
    return this.db
      .select()
      .from(cxSavedFilters)
      .where(eq(cxSavedFilters.userId, userId))
      .orderBy(desc(cxSavedFilters.updatedAt));
  }

  createSavedFilter(userId: string, name: string, filterPayload: Record<string, unknown>, isDefault = false) {
    return this.db
      .insert(cxSavedFilters)
      .values({ userId, name, filterPayload, isDefault })
      .returning();
  }

  deleteSavedFilter(userId: string, id: string) {
    return this.db
      .delete(cxSavedFilters)
      .where(and(eq(cxSavedFilters.id, id), eq(cxSavedFilters.userId, userId)));
  }

  // ─── Rules & smart collections ─────────────────────────────────────────────

  listActiveRules(ruleType?: string) {
    const conds = [eq(cxExperienceRules.isActive, true)];
    if (ruleType) conds.push(eq(cxExperienceRules.ruleType, ruleType));
    return this.db
      .select()
      .from(cxExperienceRules)
      .where(and(...conds))
      .orderBy(asc(cxExperienceRules.priority));
  }

  listRules() {
    return this.db.select().from(cxExperienceRules).orderBy(asc(cxExperienceRules.priority));
  }

  upsertRule(data: {
    slug: string;
    name: string;
    ruleType: string;
    priority?: number;
    isActive?: boolean;
    conditions?: Record<string, unknown>;
    actions?: Record<string, unknown>;
  }) {
    return this.db
      .insert(cxExperienceRules)
      .values({
        slug: data.slug,
        name: data.name,
        ruleType: data.ruleType,
        priority: data.priority ?? 100,
        isActive: data.isActive ?? true,
        conditions: data.conditions ?? {},
        actions: data.actions ?? {},
      })
      .onConflictDoUpdate({
        target: cxExperienceRules.slug,
        set: {
          name: data.name,
          ruleType: data.ruleType,
          priority: data.priority ?? 100,
          isActive: data.isActive ?? true,
          conditions: data.conditions ?? {},
          actions: data.actions ?? {},
          updatedAt: new Date(),
        },
      })
      .returning();
  }

  listSmartCollections(activeOnly = true) {
    const q = this.db.select().from(cxSmartCollections).orderBy(asc(cxSmartCollections.sortOrder));
    if (activeOnly) return q.where(eq(cxSmartCollections.isActive, true));
    return q;
  }

  findSmartCollection(slug: string) {
    return this.db.select().from(cxSmartCollections).where(eq(cxSmartCollections.slug, slug)).limit(1);
  }

  // ─── Events ────────────────────────────────────────────────────────────────

  insertEvent(row: {
    eventType: string;
    userId?: string | null;
    guestId?: string | null;
    sessionId?: string | null;
    brandId?: string | null;
    payload?: Record<string, unknown>;
  }) {
    return this.db
      .insert(cxEvents)
      .values({
        eventType: row.eventType,
        userId: row.userId ?? null,
        guestId: row.guestId ?? null,
        sessionId: row.sessionId ?? null,
        brandId: row.brandId ?? null,
        payload: row.payload ?? {},
      })
      .returning();
  }

  findEventById(id: string) {
    return this.db.select().from(cxEvents).where(eq(cxEvents.id, id)).limit(1);
  }

  markEventProcessed(id: string) {
    return this.db.update(cxEvents).set({ processedAt: new Date() }).where(eq(cxEvents.id, id));
  }

  listRecentEvents(limit = 50, eventType?: string) {
    const conds = eventType ? [eq(cxEvents.eventType, eventType)] : [];
    return this.db
      .select()
      .from(cxEvents)
      .where(conds.length ? and(...conds) : undefined)
      .orderBy(desc(cxEvents.createdAt))
      .limit(limit);
  }

  // ─── Rec analytics ─────────────────────────────────────────────────────────

  insertImpression(row: {
    userId?: string | null;
    guestId?: string | null;
    block: string;
    productId?: string | null;
    position?: number | null;
    surface?: string | null;
  }) {
    return this.db.insert(cxRecommendationImpressions).values({
      userId: row.userId ?? null,
      guestId: row.guestId ?? null,
      block: row.block,
      productId: row.productId ?? null,
      position: row.position ?? null,
      surface: row.surface ?? null,
    });
  }

  insertClick(row: {
    userId?: string | null;
    guestId?: string | null;
    block: string;
    productId?: string | null;
    position?: number | null;
    surface?: string | null;
    revenue?: string | null;
  }) {
    return this.db.insert(cxRecommendationClicks).values({
      userId: row.userId ?? null,
      guestId: row.guestId ?? null,
      block: row.block,
      productId: row.productId ?? null,
      position: row.position ?? null,
      surface: row.surface ?? null,
      revenue: row.revenue ?? null,
    });
  }

  async rollupRecommendationDaily(days = 1) {
    const since = new Date();
    since.setDate(since.getDate() - days);
    const imp = await this.db
      .select({
        day: sql<string>`(${cxRecommendationImpressions.createdAt})::date`.as('day'),
        block: cxRecommendationImpressions.block,
        impressions: count(),
      })
      .from(cxRecommendationImpressions)
      .where(gte(cxRecommendationImpressions.createdAt, since))
      .groupBy(sql`(${cxRecommendationImpressions.createdAt})::date`, cxRecommendationImpressions.block);

    for (const row of imp) {
      await this.db
        .insert(cxRecommendationDaily)
        .values({
          date: row.day,
          block: row.block,
          impressions: Number(row.impressions),
        })
        .onConflictDoUpdate({
          target: [cxRecommendationDaily.date, cxRecommendationDaily.block],
          set: { impressions: Number(row.impressions), updatedAt: new Date() },
        });
    }

    const clicks = await this.db
      .select({
        day: sql<string>`(${cxRecommendationClicks.createdAt})::date`.as('day'),
        block: cxRecommendationClicks.block,
        clicks: count(),
        revenue: sql<string>`COALESCE(SUM(${cxRecommendationClicks.revenue}), 0)`,
      })
      .from(cxRecommendationClicks)
      .where(gte(cxRecommendationClicks.createdAt, since))
      .groupBy(sql`(${cxRecommendationClicks.createdAt})::date`, cxRecommendationClicks.block);

    for (const row of clicks) {
      await this.db
        .insert(cxRecommendationDaily)
        .values({
          date: row.day,
          block: row.block,
          clicks: Number(row.clicks),
          revenue: String(row.revenue),
        })
        .onConflictDoUpdate({
          target: [cxRecommendationDaily.date, cxRecommendationDaily.block],
          set: {
            clicks: Number(row.clicks),
            revenue: String(row.revenue),
            updatedAt: new Date(),
          },
        });
    }
  }

  recommendationStats(days = 30) {
    const since = new Date();
    since.setDate(since.getDate() - days);
    return this.db
      .select()
      .from(cxRecommendationDaily)
      .where(gte(cxRecommendationDaily.date, since.toISOString().slice(0, 10)))
      .orderBy(desc(cxRecommendationDaily.date));
  }

  // ─── Gift finder ───────────────────────────────────────────────────────────

  insertGiftSession(row: {
    userId?: string | null;
    guestId?: string | null;
    answers: Record<string, unknown>;
    resultCount: number;
    correlationId?: string | null;
  }) {
    return this.db.insert(cxGiftFinderSessions).values({
      userId: row.userId ?? null,
      guestId: row.guestId ?? null,
      answers: row.answers,
      resultCount: row.resultCount,
      correlationId: row.correlationId ?? null,
    }).returning();
  }

  countGiftSessions(days = 30) {
    const since = new Date();
    since.setDate(since.getDate() - days);
    return this.db
      .select({ total: count() })
      .from(cxGiftFinderSessions)
      .where(gte(cxGiftFinderSessions.createdAt, since));
  }

  // ─── Consent ───────────────────────────────────────────────────────────────

  insertConsentAudit(row: {
    userId?: string | null;
    guestId?: string | null;
    consentType: string;
    granted: boolean;
    source?: string;
    metadata?: Record<string, unknown>;
  }) {
    return this.db.insert(cxConsentAudit).values({
      userId: row.userId ?? null,
      guestId: row.guestId ?? null,
      consentType: row.consentType,
      granted: row.granted,
      source: row.source ?? 'preferences',
      metadata: row.metadata ?? {},
    });
  }

  // ─── Overview aggregations ─────────────────────────────────────────────────

  async overviewStats(days = 30) {
    const since = new Date();
    since.setDate(since.getDate() - days);

    const [profiles] = await this.db.select({ total: count() }).from(cxCustomerProfiles);
    const [events] = await this.db
      .select({ total: count() })
      .from(cxEvents)
      .where(gte(cxEvents.createdAt, since));
    const [gift] = await this.countGiftSessions(days);
    const [wishlistCount] = await this.db.select({ total: count() }).from(wishlistItems);
    const [impressions] = await this.db
      .select({ total: count() })
      .from(cxRecommendationImpressions)
      .where(gte(cxRecommendationImpressions.createdAt, since));
    const [clicks] = await this.db
      .select({ total: count() })
      .from(cxRecommendationClicks)
      .where(gte(cxRecommendationClicks.createdAt, since));

    const impressionN = Number(impressions?.total ?? 0);
    const clickN = Number(clicks?.total ?? 0);

    return {
      profiles: Number(profiles?.total ?? 0),
      events: Number(events?.total ?? 0),
      giftFinderSessions: Number(gift?.total ?? 0),
      wishlistItems: Number(wishlistCount?.total ?? 0),
      recommendationImpressions: impressionN,
      recommendationClicks: clickN,
      ctr: impressionN > 0 ? Number(((clickN / impressionN) * 100).toFixed(2)) : 0,
      days,
    };
  }

  async purchaseHistory(userId: string, limit = 20) {
    return this.db
      .select({
        orderId: orders.id,
        orderNumber: orders.orderNumber,
        status: orders.status,
        total: orders.totalAmount,
        createdAt: orders.createdAt,
        variantId: orderItems.variantId,
        productName: orderItems.productName,
        quantity: orderItems.quantity,
        unitPrice: orderItems.unitPrice,
      })
      .from(orders)
      .innerJoin(orderItems, eq(orderItems.orderId, orders.id))
      .where(eq(orders.userId, userId))
      .orderBy(desc(orders.createdAt))
      .limit(limit);
  }

  async wishlistProductIds(userId: string, limit = 24) {
    const [wl] = await this.db.select().from(wishlists).where(eq(wishlists.userId, userId)).limit(1);
    if (!wl) return [];
    const items = await this.db
      .select({ variantId: wishlistItems.variantId })
      .from(wishlistItems)
      .where(eq(wishlistItems.wishlistId, wl.id))
      .limit(limit);
    return items.map((i) => i.variantId);
  }

  findLoyalty(userId: string) {
    return this.db.select().from(loyaltyPoints).where(eq(loyaltyPoints.userId, userId)).limit(1);
  }
}
