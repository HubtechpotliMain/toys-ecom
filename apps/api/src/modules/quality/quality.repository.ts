import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, gte, sql } from 'drizzle-orm';
import {
  createDatabase,
  qualityBudgets,
  qualityContracts,
  qualityCoverageSnapshots,
  qualityDefects,
  qualityGateResults,
  qualityTestRuns,
  qualityTestSuites,
} from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class QualityRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}

  private get db() {
    return this.drizzle.db;
  }

  listSuites() {
    return this.db
      .select()
      .from(qualityTestSuites)
      .where(eq(qualityTestSuites.isActive, true))
      .orderBy(qualityTestSuites.suiteType);
  }

  getSuiteBySlug(slug: string) {
    return this.db.select().from(qualityTestSuites).where(eq(qualityTestSuites.slug, slug)).limit(1);
  }

  createRun(data: {
    suiteId?: string;
    suiteSlug: string;
    suiteType: string;
    triggerSource?: string;
    commitSha?: string;
    branch?: string;
    triggeredBy?: string;
  }) {
    return this.db
      .insert(qualityTestRuns)
      .values({
        suiteId: data.suiteId,
        suiteSlug: data.suiteSlug,
        suiteType: data.suiteType,
        status: 'running',
        triggerSource: data.triggerSource ?? 'manual',
        commitSha: data.commitSha,
        branch: data.branch,
        triggeredBy: data.triggeredBy,
        startedAt: new Date(),
      })
      .returning();
  }

  completeRun(
    id: string,
    data: {
      status: string;
      passed: number;
      failed: number;
      skipped?: number;
      durationMs?: number;
      coveragePct?: string;
      report?: Record<string, unknown>;
    },
  ) {
    return this.db
      .update(qualityTestRuns)
      .set({
        status: data.status,
        passed: data.passed,
        failed: data.failed,
        skipped: data.skipped ?? 0,
        durationMs: data.durationMs,
        coveragePct: data.coveragePct,
        report: data.report ?? {},
        finishedAt: new Date(),
        updatedAt: new Date(),
      })
      .where(eq(qualityTestRuns.id, id))
      .returning();
  }

  listRuns(opts: { suiteSlug?: string; limit?: number; since?: Date } = {}) {
    const limit = opts.limit ?? 50;
    const conditions = [];
    if (opts.suiteSlug) conditions.push(eq(qualityTestRuns.suiteSlug, opts.suiteSlug));
    if (opts.since) conditions.push(gte(qualityTestRuns.createdAt, opts.since));
    return this.db
      .select()
      .from(qualityTestRuns)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(qualityTestRuns.createdAt))
      .limit(limit);
  }

  insertCoverage(data: {
    scope: string;
    linesPct: string;
    branchesPct?: string;
    functionsPct?: string;
    statementsPct?: string;
    thresholdPct?: string;
    passedGate: boolean;
    details?: Record<string, unknown>;
    commitSha?: string;
  }) {
    return this.db.insert(qualityCoverageSnapshots).values(data).returning();
  }

  latestCoverage(scope?: string) {
    return this.db
      .select()
      .from(qualityCoverageSnapshots)
      .where(scope ? eq(qualityCoverageSnapshots.scope, scope) : undefined)
      .orderBy(desc(qualityCoverageSnapshots.createdAt))
      .limit(20);
  }

  insertGate(data: {
    gateName: string;
    status: string;
    score?: string;
    blocking?: boolean;
    checks?: Record<string, unknown>;
    commitSha?: string;
    branch?: string;
  }) {
    return this.db
      .insert(qualityGateResults)
      .values({
        gateName: data.gateName,
        status: data.status,
        score: data.score,
        blocking: data.blocking ?? true,
        checks: data.checks ?? {},
        commitSha: data.commitSha,
        branch: data.branch,
      })
      .returning();
  }

  latestGates(limit = 20) {
    return this.db
      .select()
      .from(qualityGateResults)
      .orderBy(desc(qualityGateResults.createdAt))
      .limit(limit);
  }

  listBudgets() {
    return this.db.select().from(qualityBudgets).where(eq(qualityBudgets.isActive, true));
  }

  listContracts() {
    return this.db.select().from(qualityContracts).where(eq(qualityContracts.isActive, true));
  }

  updateContractStatus(slug: string, status: string) {
    return this.db
      .update(qualityContracts)
      .set({ lastStatus: status, lastCheckedAt: new Date(), updatedAt: new Date() })
      .where(eq(qualityContracts.slug, slug))
      .returning();
  }

  listDefects(status?: string) {
    return this.db
      .select()
      .from(qualityDefects)
      .where(status ? eq(qualityDefects.status, status) : undefined)
      .orderBy(desc(qualityDefects.createdAt))
      .limit(100);
  }

  createDefect(data: {
    title: string;
    severity?: string;
    module?: string;
    source?: string;
    linkedTestSlug?: string;
    metadata?: Record<string, unknown>;
  }) {
    return this.db
      .insert(qualityDefects)
      .values({
        title: data.title,
        severity: data.severity ?? 'medium',
        module: data.module,
        source: data.source,
        linkedTestSlug: data.linkedTestSlug,
        metadata: data.metadata ?? {},
      })
      .returning();
  }

  resolveDefect(id: string) {
    return this.db
      .update(qualityDefects)
      .set({ status: 'resolved', resolvedAt: new Date(), updatedAt: new Date() })
      .where(eq(qualityDefects.id, id))
      .returning();
  }

  overviewCounts(since: Date) {
    return Promise.all([
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(qualityTestRuns)
        .where(gte(qualityTestRuns.createdAt, since)),
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(qualityTestRuns)
        .where(and(gte(qualityTestRuns.createdAt, since), eq(qualityTestRuns.status, 'failed'))),
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(qualityDefects)
        .where(eq(qualityDefects.status, 'open')),
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(qualityTestSuites)
        .where(eq(qualityTestSuites.isActive, true)),
    ]);
  }
}
