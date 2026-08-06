import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, inArray, isNull, lt, ne, sql, gte } from 'drizzle-orm';
import {
  aiCostDaily,
  aiJobs,
  aiPromptTemplates,
  aiPromptVersions,
  aiProviders,
  aiRequestLogs,
  createDatabase,
} from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class AiPlatformRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() {
    return this.drizzle.db;
  }

  listProviders() {
    return this.db.select().from(aiProviders).orderBy(aiProviders.priority);
  }

  listTemplates(module?: string) {
    if (module) {
      return this.db
        .select()
        .from(aiPromptTemplates)
        .where(eq(aiPromptTemplates.module, module))
        .orderBy(aiPromptTemplates.slug);
    }
    return this.db
      .select()
      .from(aiPromptTemplates)
      .orderBy(aiPromptTemplates.module, aiPromptTemplates.slug);
  }

  findTemplateById(id: string) {
    return this.db.select().from(aiPromptTemplates).where(eq(aiPromptTemplates.id, id)).limit(1);
  }

  findTemplateBySlug(slug: string) {
    return this.db.select().from(aiPromptTemplates).where(eq(aiPromptTemplates.slug, slug)).limit(1);
  }

  createTemplate(data: typeof aiPromptTemplates.$inferInsert) {
    return this.db.insert(aiPromptTemplates).values(data).returning();
  }

  updateTemplate(id: string, data: Partial<typeof aiPromptTemplates.$inferInsert>) {
    return this.db
      .update(aiPromptTemplates)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(aiPromptTemplates.id, id))
      .returning();
  }

  findProductionVersion(templateId: string) {
    return this.db
      .select()
      .from(aiPromptVersions)
      .where(and(eq(aiPromptVersions.templateId, templateId), eq(aiPromptVersions.status, 'production')))
      .orderBy(desc(aiPromptVersions.version))
      .limit(1);
  }

  findVersionById(id: string) {
    return this.db.select().from(aiPromptVersions).where(eq(aiPromptVersions.id, id)).limit(1);
  }

  listVersions(templateId: string) {
    return this.db
      .select()
      .from(aiPromptVersions)
      .where(eq(aiPromptVersions.templateId, templateId))
      .orderBy(desc(aiPromptVersions.version));
  }

  async nextVersionNumber(templateId: string) {
    const [row] = await this.db
      .select({ max: sql<number>`coalesce(max(${aiPromptVersions.version}), 0)::int` })
      .from(aiPromptVersions)
      .where(eq(aiPromptVersions.templateId, templateId));
    return (row?.max ?? 0) + 1;
  }

  createVersion(data: typeof aiPromptVersions.$inferInsert) {
    return this.db.insert(aiPromptVersions).values(data).returning();
  }

  updateVersion(id: string, data: Partial<typeof aiPromptVersions.$inferInsert>) {
    return this.db
      .update(aiPromptVersions)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(aiPromptVersions.id, id))
      .returning();
  }

  archiveProductionVersions(templateId: string, exceptId?: string) {
    const conditions = [
      eq(aiPromptVersions.templateId, templateId),
      eq(aiPromptVersions.status, 'production'),
    ];
    if (exceptId) conditions.push(ne(aiPromptVersions.id, exceptId));
    return this.db
      .update(aiPromptVersions)
      .set({ status: 'archived', updatedAt: new Date() })
      .where(and(...conditions))
      .returning();
  }

  createRequestLog(data: typeof aiRequestLogs.$inferInsert) {
    return this.db.insert(aiRequestLogs).values(data).returning();
  }

  listRequestLogs(params: { module?: string; status?: string; limit?: number; offset?: number }) {
    const limit = Math.min(params.limit ?? 50, 200);
    const offset = params.offset ?? 0;
    const conditions = [];
    if (params.module) conditions.push(eq(aiRequestLogs.module, params.module));
    if (params.status) conditions.push(eq(aiRequestLogs.status, params.status));
    const where = conditions.length ? and(...conditions) : undefined;
    return this.db
      .select()
      .from(aiRequestLogs)
      .where(where)
      .orderBy(desc(aiRequestLogs.createdAt))
      .limit(limit)
      .offset(offset);
  }

  async usageSummary(days = 30) {
    const from = new Date();
    from.setDate(from.getDate() - days);
    const [row] = await this.db
      .select({
        requests: sql<number>`count(*)::int`,
        success: sql<number>`count(*) filter (where ${aiRequestLogs.status} = 'success')::int`,
        failures: sql<number>`count(*) filter (where ${aiRequestLogs.status} = 'error')::int`,
        totalTokens: sql<number>`coalesce(sum(${aiRequestLogs.totalTokens}), 0)::int`,
        totalCost: sql<string>`coalesce(sum(${aiRequestLogs.estimatedCost}), 0)`,
        avgLatencyMs: sql<string>`coalesce(avg(${aiRequestLogs.latencyMs}), 0)`,
        cacheHits: sql<number>`count(*) filter (where ${aiRequestLogs.cacheHit} = true)::int`,
      })
      .from(aiRequestLogs)
      .where(sql`${aiRequestLogs.createdAt} >= ${from}`);
    return row ?? {
      requests: 0,
      success: 0,
      failures: 0,
      totalTokens: 0,
      totalCost: '0',
      avgLatencyMs: '0',
      cacheHits: 0,
    };
  }

  createJob(data: typeof aiJobs.$inferInsert) {
    return this.db.insert(aiJobs).values(data).returning();
  }

  findJobById(id: string) {
    return this.db.select().from(aiJobs).where(eq(aiJobs.id, id)).limit(1);
  }

  /** One-active lock helper — pending/processing product_complete for a product. */
  findActiveProductCompleteJob(productId: string) {
    return this.db
      .select()
      .from(aiJobs)
      .where(
        and(
          eq(aiJobs.jobType, 'product_complete'),
          inArray(aiJobs.status, ['pending', 'processing']),
          sql`${aiJobs.metadata}->>'productId' = ${productId}`,
        ),
      )
      .orderBy(desc(aiJobs.createdAt))
      .limit(1);
  }

  /** Pending jobs never started — candidates for startup recovery / redispatch. */
  findOrphanedPendingJobs(jobType: string, createdBefore: Date, limit = 50) {
    return this.db
      .select()
      .from(aiJobs)
      .where(
        and(
          eq(aiJobs.jobType, jobType),
          eq(aiJobs.status, 'pending'),
          isNull(aiJobs.startedAt),
          lt(aiJobs.createdAt, createdBefore),
        ),
      )
      .orderBy(desc(aiJobs.createdAt))
      .limit(limit);
  }

  listJobs(params: { status?: string; limit?: number; offset?: number }) {
    const limit = Math.min(params.limit ?? 50, 200);
    const offset = params.offset ?? 0;
    const conditions = [];
    if (params.status) conditions.push(eq(aiJobs.status, params.status));
    const where = conditions.length ? and(...conditions) : undefined;
    return this.db
      .select()
      .from(aiJobs)
      .where(where)
      .orderBy(desc(aiJobs.createdAt))
      .limit(limit)
      .offset(offset);
  }

  updateJob(id: string, data: Partial<typeof aiJobs.$inferInsert>) {
    return this.db
      .update(aiJobs)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(aiJobs.id, id))
      .returning();
  }

  /** Atomic claim — only one runner (BullMQ, watchdog, local) may start a pending job. */
  claimPendingJob(id: string) {
    return this.db
      .update(aiJobs)
      .set({
        status: 'processing',
        startedAt: sql`COALESCE(${aiJobs.startedAt}, NOW())`,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(aiJobs.id, id),
          eq(aiJobs.status, 'pending'),
          isNull(aiJobs.startedAt),
        ),
      )
      .returning();
  }

  async costDailyBreakdown(days = 30) {
    const from = new Date();
    from.setDate(from.getDate() - days);
    return this.db
      .select({
        day: sql<string>`date_trunc('day', ${aiRequestLogs.createdAt})::date`,
        requests: sql<number>`count(*)::int`,
        tokens: sql<number>`coalesce(sum(${aiRequestLogs.totalTokens}), 0)::int`,
        cost: sql<string>`coalesce(sum(${aiRequestLogs.estimatedCost}), 0)`,
        cacheHits: sql<number>`count(*) filter (where ${aiRequestLogs.cacheHit} = true)::int`,
      })
      .from(aiRequestLogs)
      .where(gte(aiRequestLogs.createdAt, from))
      .groupBy(sql`date_trunc('day', ${aiRequestLogs.createdAt})::date`)
      .orderBy(sql`date_trunc('day', ${aiRequestLogs.createdAt})::date`);
  }

  async costByModule(days = 30) {
    const from = new Date();
    from.setDate(from.getDate() - days);
    return this.db
      .select({
        module: aiRequestLogs.module,
        requests: sql<number>`count(*)::int`,
        tokens: sql<number>`coalesce(sum(${aiRequestLogs.totalTokens}), 0)::int`,
        cost: sql<string>`coalesce(sum(${aiRequestLogs.estimatedCost}), 0)`,
      })
      .from(aiRequestLogs)
      .where(gte(aiRequestLogs.createdAt, from))
      .groupBy(aiRequestLogs.module)
      .orderBy(sql`coalesce(sum(${aiRequestLogs.estimatedCost}), 0) desc`);
  }

  async costByProvider(days = 30) {
    const from = new Date();
    from.setDate(from.getDate() - days);
    return this.db
      .select({
        provider: aiRequestLogs.provider,
        requests: sql<number>`count(*)::int`,
        tokens: sql<number>`coalesce(sum(${aiRequestLogs.totalTokens}), 0)::int`,
        cost: sql<string>`coalesce(sum(${aiRequestLogs.estimatedCost}), 0)`,
        cacheHits: sql<number>`count(*) filter (where ${aiRequestLogs.cacheHit} = true)::int`,
      })
      .from(aiRequestLogs)
      .where(gte(aiRequestLogs.createdAt, from))
      .groupBy(aiRequestLogs.provider)
      .orderBy(sql`coalesce(sum(${aiRequestLogs.estimatedCost}), 0) desc`);
  }

  async rollupCostDaily(days = 1) {
    const from = new Date();
    from.setDate(from.getDate() - days);
    const rows = await this.db
      .select({
        day: sql<string>`date_trunc('day', ${aiRequestLogs.createdAt})::date`,
        module: aiRequestLogs.module,
        provider: aiRequestLogs.provider,
        requests: sql<number>`count(*)::int`,
        tokens: sql<number>`coalesce(sum(${aiRequestLogs.totalTokens}), 0)::int`,
        cost: sql<string>`coalesce(sum(${aiRequestLogs.estimatedCost}), 0)`,
        cacheHits: sql<number>`count(*) filter (where ${aiRequestLogs.cacheHit} = true)::int`,
      })
      .from(aiRequestLogs)
      .where(gte(aiRequestLogs.createdAt, from))
      .groupBy(
        sql`date_trunc('day', ${aiRequestLogs.createdAt})::date`,
        aiRequestLogs.module,
        aiRequestLogs.provider,
      );

    for (const row of rows) {
      await this.db
        .insert(aiCostDaily)
        .values({
          day: row.day,
          module: row.module,
          provider: row.provider,
          requests: row.requests,
          tokens: row.tokens,
          cost: row.cost,
          cacheHits: row.cacheHits,
        })
        .onConflictDoUpdate({
          target: [aiCostDaily.day, aiCostDaily.module, aiCostDaily.provider],
          set: {
            requests: row.requests,
            tokens: row.tokens,
            cost: row.cost,
            cacheHits: row.cacheHits,
            updatedAt: new Date(),
          },
        });
    }
    return rows.length;
  }

  findRequestLogById(id: string) {
    return this.db.select().from(aiRequestLogs).where(eq(aiRequestLogs.id, id)).limit(1);
  }

  async analyticsOverview(days = 30) {
    const from = new Date();
    from.setDate(from.getDate() - days);
    const [row] = await this.db
      .select({
        requests: sql<number>`count(*)::int`,
        success: sql<number>`count(*) filter (where ${aiRequestLogs.status} = 'success')::int`,
        failures: sql<number>`count(*) filter (where ${aiRequestLogs.status} = 'error')::int`,
        totalTokens: sql<number>`coalesce(sum(${aiRequestLogs.totalTokens}), 0)::int`,
        totalCost: sql<string>`coalesce(sum(${aiRequestLogs.estimatedCost}), 0)`,
        avgLatencyMs: sql<string>`coalesce(avg(${aiRequestLogs.latencyMs}), 0)`,
        p95LatencyMs: sql<string>`coalesce(percentile_cont(0.95) within group (order by ${aiRequestLogs.latencyMs}), 0)`,
        cacheHits: sql<number>`count(*) filter (where ${aiRequestLogs.cacheHit} = true)::int`,
        customerRequests: sql<number>`count(*) filter (where ${aiRequestLogs.metadata}->>'actor' = 'customer')::int`,
      })
      .from(aiRequestLogs)
      .where(gte(aiRequestLogs.createdAt, from));
    return row;
  }

  async analyticsByFeature(days = 30) {
    const from = new Date();
    from.setDate(from.getDate() - days);
    return this.db
      .select({
        module: aiRequestLogs.module,
        feature: aiRequestLogs.feature,
        requests: sql<number>`count(*)::int`,
        failures: sql<number>`count(*) filter (where ${aiRequestLogs.status} = 'error')::int`,
        avgLatencyMs: sql<string>`coalesce(avg(${aiRequestLogs.latencyMs}), 0)`,
        totalCost: sql<string>`coalesce(sum(${aiRequestLogs.estimatedCost}), 0)`,
      })
      .from(aiRequestLogs)
      .where(gte(aiRequestLogs.createdAt, from))
      .groupBy(aiRequestLogs.module, aiRequestLogs.feature)
      .orderBy(sql`count(*) desc`);
  }

  async analyticsByPrompt(days = 30) {
    const from = new Date();
    from.setDate(from.getDate() - days);
    return this.db
      .select({
        promptSlug: aiRequestLogs.promptSlug,
        promptVersion: aiRequestLogs.promptVersion,
        requests: sql<number>`count(*)::int`,
        failures: sql<number>`count(*) filter (where ${aiRequestLogs.status} = 'error')::int`,
        avgLatencyMs: sql<string>`coalesce(avg(${aiRequestLogs.latencyMs}), 0)`,
        totalCost: sql<string>`coalesce(sum(${aiRequestLogs.estimatedCost}), 0)`,
        cacheHits: sql<number>`count(*) filter (where ${aiRequestLogs.cacheHit} = true)::int`,
      })
      .from(aiRequestLogs)
      .where(gte(aiRequestLogs.createdAt, from))
      .groupBy(aiRequestLogs.promptSlug, aiRequestLogs.promptVersion)
      .orderBy(sql`count(*) desc`);
  }

  async analyticsProviderHealth(days = 7) {
    const from = new Date();
    from.setDate(from.getDate() - days);
    return this.db
      .select({
        provider: aiRequestLogs.provider,
        requests: sql<number>`count(*)::int`,
        failures: sql<number>`count(*) filter (where ${aiRequestLogs.status} = 'error')::int`,
        avgLatencyMs: sql<string>`coalesce(avg(${aiRequestLogs.latencyMs}), 0)`,
        totalCost: sql<string>`coalesce(sum(${aiRequestLogs.estimatedCost}), 0)`,
      })
      .from(aiRequestLogs)
      .where(gte(aiRequestLogs.createdAt, from))
      .groupBy(aiRequestLogs.provider)
      .orderBy(aiRequestLogs.provider);
  }

  async analyticsDailyRequests(days = 30) {
    const from = new Date();
    from.setDate(from.getDate() - days);
    return this.db
      .select({
        day: sql<string>`date_trunc('day', ${aiRequestLogs.createdAt})::date`,
        requests: sql<number>`count(*)::int`,
        failures: sql<number>`count(*) filter (where ${aiRequestLogs.status} = 'error')::int`,
        totalCost: sql<string>`coalesce(sum(${aiRequestLogs.estimatedCost}), 0)`,
      })
      .from(aiRequestLogs)
      .where(gte(aiRequestLogs.createdAt, from))
      .groupBy(sql`date_trunc('day', ${aiRequestLogs.createdAt})::date`)
      .orderBy(sql`date_trunc('day', ${aiRequestLogs.createdAt})::date`);
  }
}
