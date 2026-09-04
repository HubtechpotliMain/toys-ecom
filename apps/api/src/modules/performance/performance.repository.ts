import { Inject, Injectable } from '@nestjs/common';
import { desc, eq, gte, and, sql, count, max } from 'drizzle-orm';
import {
  createDatabase,
  performanceBenchmarkRuns,
  performanceBudgets,
  performanceCacheInvalidations,
  performanceClientErrors,
  performanceMetricSnapshots,
  performanceSlowQueries,
  rateLimitRules,
} from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class PerformanceRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}

  private get db() {
    return this.drizzle.db;
  }

  listBudgets() {
    return this.db.select().from(performanceBudgets).where(eq(performanceBudgets.isActive, true));
  }

  upsertBudget(data: {
    slug: string;
    name: string;
    metricType: string;
    targetValue: string;
    unit?: string;
  }) {
    return this.db
      .insert(performanceBudgets)
      .values({
        slug: data.slug,
        name: data.name,
        metricType: data.metricType,
        targetValue: data.targetValue,
        unit: data.unit ?? 'ms',
      })
      .onConflictDoUpdate({
        target: performanceBudgets.slug,
        set: {
          name: data.name,
          metricType: data.metricType,
          targetValue: data.targetValue,
          unit: data.unit ?? 'ms',
          updatedAt: new Date(),
        },
      })
      .returning();
  }

  insertMetricSnapshot(data: {
    metricType: string;
    namespace?: string;
    value: string;
    unit?: string;
    dimensions?: Record<string, unknown>;
  }) {
    return this.db.insert(performanceMetricSnapshots).values(data).returning();
  }

  listMetricSnapshots(metricType: string, since: Date, limit = 500) {
    return this.db
      .select()
      .from(performanceMetricSnapshots)
      .where(
        and(
          eq(performanceMetricSnapshots.metricType, metricType),
          gte(performanceMetricSnapshots.capturedAt, since),
        ),
      )
      .orderBy(desc(performanceMetricSnapshots.capturedAt))
      .limit(limit);
  }

  listRecentMetrics(since: Date, limit = 200) {
    return this.db
      .select()
      .from(performanceMetricSnapshots)
      .where(gte(performanceMetricSnapshots.capturedAt, since))
      .orderBy(desc(performanceMetricSnapshots.capturedAt))
      .limit(limit);
  }

  createBenchmarkRun(benchmarkType: string, target?: string) {
    return this.db
      .insert(performanceBenchmarkRuns)
      .values({
        benchmarkType,
        target: target ?? null,
        status: 'running',
        startedAt: new Date(),
      })
      .returning();
  }

  completeBenchmarkRun(
    id: string,
    data: {
      status: string;
      durationMs: number;
      result: Record<string, unknown>;
      errorMessage?: string;
    },
  ) {
    return this.db
      .update(performanceBenchmarkRuns)
      .set({
        status: data.status,
        durationMs: data.durationMs,
        result: data.result,
        errorMessage: data.errorMessage ?? null,
        completedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(performanceBenchmarkRuns.id, id))
      .returning();
  }

  listBenchmarkRuns(limit = 30) {
    return this.db
      .select()
      .from(performanceBenchmarkRuns)
      .orderBy(desc(performanceBenchmarkRuns.createdAt))
      .limit(limit);
  }

  insertSlowQuery(data: {
    queryHash: string;
    queryPreview: string;
    durationMs: number;
    sourceModule?: string;
    route?: string;
    metadata?: Record<string, unknown>;
  }) {
    return this.db.insert(performanceSlowQueries).values(data).returning();
  }

  insertClientError(data: {
    fingerprint: string;
    message: string;
    source: string;
    path?: string;
    digest?: string;
    stack?: string;
    userAgent?: string;
  }) {
    return this.db.insert(performanceClientErrors).values(data).returning({ id: performanceClientErrors.id });
  }

  /** Same failure across users, newest group first. */
  listClientErrorGroups(since: Date, limit = 50) {
    return this.db
      .select({
        fingerprint: performanceClientErrors.fingerprint,
        message: max(performanceClientErrors.message),
        source: max(performanceClientErrors.source),
        samplePath: max(performanceClientErrors.path),
        occurrences: count(),
        affectedPaths: sql<number>`count(distinct ${performanceClientErrors.path})`,
        lastSeen: max(performanceClientErrors.capturedAt),
      })
      .from(performanceClientErrors)
      .where(gte(performanceClientErrors.capturedAt, since))
      .groupBy(performanceClientErrors.fingerprint)
      .orderBy(desc(max(performanceClientErrors.capturedAt)))
      .limit(limit);
  }

  listSlowQueries(limit = 50) {
    return this.db
      .select()
      .from(performanceSlowQueries)
      .orderBy(desc(performanceSlowQueries.capturedAt))
      .limit(limit);
  }

  logCacheInvalidation(data: {
    namespace: string;
    pattern: string;
    keysDeleted: number;
    triggeredBy?: string;
    actorId?: string;
    metadata?: Record<string, unknown>;
  }) {
    return this.db.insert(performanceCacheInvalidations).values(data).returning();
  }

  listCacheInvalidations(limit = 50) {
    return this.db
      .select()
      .from(performanceCacheInvalidations)
      .orderBy(desc(performanceCacheInvalidations.createdAt))
      .limit(limit);
  }

  listRateLimitRules() {
    return this.db.select().from(rateLimitRules).where(eq(rateLimitRules.isActive, true));
  }

  upsertRateLimitRule(data: {
    name: string;
    path: string;
    method?: string;
    limit: number;
    windowSeconds: number;
  }) {
    return this.db
      .insert(rateLimitRules)
      .values({
        name: data.name,
        path: data.path,
        method: data.method ?? '*',
        limit: data.limit,
        windowSeconds: data.windowSeconds,
      })
      .onConflictDoUpdate({
        target: rateLimitRules.name,
        set: {
          path: data.path,
          method: data.method ?? '*',
          limit: data.limit,
          windowSeconds: data.windowSeconds,
          updatedAt: new Date(),
        },
      })
      .returning();
  }
}
