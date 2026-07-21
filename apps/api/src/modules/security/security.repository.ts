import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, gte, sql } from 'drizzle-orm';
import {
  createDatabase,
  securityConsentRecords,
  securityDataRequests,
  securityEvents,
  securityFraudSignals,
  securityIpReputation,
  securityPolicies,
  securityThreatAlerts,
} from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class SecurityRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}

  private get db() {
    return this.drizzle.db;
  }

  insertEvent(data: {
    eventType: string;
    severity?: string;
    actorType?: string;
    actorId?: string;
    targetType?: string;
    targetId?: string;
    ipAddress?: string;
    userAgent?: string;
    requestId?: string;
    payload?: Record<string, unknown>;
  }) {
    return this.db
      .insert(securityEvents)
      .values({
        eventType: data.eventType,
        severity: data.severity ?? 'info',
        actorType: data.actorType,
        actorId: data.actorId,
        targetType: data.targetType,
        targetId: data.targetId,
        ipAddress: data.ipAddress,
        userAgent: data.userAgent,
        requestId: data.requestId,
        payload: data.payload ?? {},
      })
      .returning();
  }

  listEvents(opts: { limit?: number; eventType?: string; severity?: string; since?: Date } = {}) {
    const limit = opts.limit ?? 50;
    const conditions = [];
    if (opts.eventType) conditions.push(eq(securityEvents.eventType, opts.eventType));
    if (opts.severity) conditions.push(eq(securityEvents.severity, opts.severity));
    if (opts.since) conditions.push(gte(securityEvents.createdAt, opts.since));
    return this.db
      .select()
      .from(securityEvents)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(securityEvents.createdAt))
      .limit(limit);
  }

  countEventsSince(since: Date) {
    return this.db
      .select({
        eventType: securityEvents.eventType,
        count: sql<number>`count(*)::int`,
      })
      .from(securityEvents)
      .where(gte(securityEvents.createdAt, since))
      .groupBy(securityEvents.eventType);
  }

  insertFraudSignal(data: {
    signalType: string;
    riskScore: number;
    userId?: string;
    orderId?: string;
    ipAddress?: string;
    details?: Record<string, unknown>;
  }) {
    return this.db
      .insert(securityFraudSignals)
      .values({
        signalType: data.signalType,
        riskScore: data.riskScore,
        userId: data.userId,
        orderId: data.orderId,
        ipAddress: data.ipAddress,
        details: data.details ?? {},
      })
      .returning();
  }

  listFraudSignals(opts: { status?: string; limit?: number } = {}) {
    const limit = opts.limit ?? 50;
    return this.db
      .select()
      .from(securityFraudSignals)
      .where(opts.status ? eq(securityFraudSignals.status, opts.status) : undefined)
      .orderBy(desc(securityFraudSignals.createdAt))
      .limit(limit);
  }

  resolveFraudSignal(id: string, adminId: string) {
    return this.db
      .update(securityFraudSignals)
      .set({
        status: 'resolved',
        resolvedAt: new Date(),
        resolvedBy: adminId,
        updatedAt: new Date(),
      })
      .where(eq(securityFraudSignals.id, id))
      .returning();
  }

  insertThreat(data: {
    alertType: string;
    severity: string;
    title: string;
    description?: string;
    source?: string;
    metadata?: Record<string, unknown>;
  }) {
    return this.db
      .insert(securityThreatAlerts)
      .values({
        alertType: data.alertType,
        severity: data.severity,
        title: data.title,
        description: data.description,
        source: data.source,
        metadata: data.metadata ?? {},
      })
      .returning();
  }

  listThreats(opts: { status?: string; limit?: number } = {}) {
    const limit = opts.limit ?? 50;
    return this.db
      .select()
      .from(securityThreatAlerts)
      .where(opts.status ? eq(securityThreatAlerts.status, opts.status) : undefined)
      .orderBy(desc(securityThreatAlerts.createdAt))
      .limit(limit);
  }

  acknowledgeThreat(id: string, adminId: string) {
    return this.db
      .update(securityThreatAlerts)
      .set({
        status: 'acknowledged',
        acknowledgedAt: new Date(),
        acknowledgedBy: adminId,
        updatedAt: new Date(),
      })
      .where(eq(securityThreatAlerts.id, id))
      .returning();
  }

  listPolicies() {
    return this.db.select().from(securityPolicies).orderBy(securityPolicies.category);
  }

  getPolicyBySlug(slug: string) {
    return this.db.select().from(securityPolicies).where(eq(securityPolicies.slug, slug)).limit(1);
  }

  updatePolicy(slug: string, config: Record<string, unknown>, isActive?: boolean) {
    return this.db
      .update(securityPolicies)
      .set({
        config,
        ...(typeof isActive === 'boolean' ? { isActive } : {}),
        updatedAt: new Date(),
      })
      .where(eq(securityPolicies.slug, slug))
      .returning();
  }

  insertConsent(data: {
    userId?: string;
    guestId?: string;
    consentType: string;
    granted: boolean;
    version?: string;
    source?: string;
    ipAddress?: string;
    metadata?: Record<string, unknown>;
  }) {
    return this.db
      .insert(securityConsentRecords)
      .values({
        userId: data.userId,
        guestId: data.guestId,
        consentType: data.consentType,
        granted: data.granted,
        version: data.version ?? '1.0',
        source: data.source,
        ipAddress: data.ipAddress,
        metadata: data.metadata ?? {},
      })
      .returning();
  }

  listConsents(opts: { userId?: string; limit?: number } = {}) {
    const limit = opts.limit ?? 100;
    return this.db
      .select()
      .from(securityConsentRecords)
      .where(opts.userId ? eq(securityConsentRecords.userId, opts.userId) : undefined)
      .orderBy(desc(securityConsentRecords.createdAt))
      .limit(limit);
  }

  insertDataRequest(data: {
    userId?: string;
    email: string;
    requestType: string;
    payload?: Record<string, unknown>;
  }) {
    return this.db
      .insert(securityDataRequests)
      .values({
        userId: data.userId,
        email: data.email,
        requestType: data.requestType,
        payload: data.payload ?? {},
      })
      .returning();
  }

  listDataRequests(opts: { status?: string; limit?: number } = {}) {
    const limit = opts.limit ?? 50;
    return this.db
      .select()
      .from(securityDataRequests)
      .where(opts.status ? eq(securityDataRequests.status, opts.status) : undefined)
      .orderBy(desc(securityDataRequests.createdAt))
      .limit(limit);
  }

  processDataRequest(id: string, adminId: string, status: string, notes?: string) {
    return this.db
      .update(securityDataRequests)
      .set({
        status,
        notes,
        processedAt: new Date(),
        processedBy: adminId,
        updatedAt: new Date(),
      })
      .where(eq(securityDataRequests.id, id))
      .returning();
  }

  upsertIpReputation(ip: string, delta: number, reason?: string) {
    return this.db
      .insert(securityIpReputation)
      .values({
        ipAddress: ip,
        score: Math.max(0, delta),
        hits: 1,
        reason,
        blocked: delta >= 90,
        lastSeenAt: new Date(),
      })
      .onConflictDoUpdate({
        target: securityIpReputation.ipAddress,
        set: {
          score: sql`LEAST(100, GREATEST(0, ${securityIpReputation.score} + ${delta}))`,
          hits: sql`${securityIpReputation.hits} + 1`,
          reason: reason ?? sql`${securityIpReputation.reason}`,
          blocked: sql`CASE WHEN (${securityIpReputation.score} + ${delta}) >= 90 THEN true ELSE ${securityIpReputation.blocked} END`,
          lastSeenAt: new Date(),
          updatedAt: new Date(),
        },
      })
      .returning();
  }

  getIpReputation(ip: string) {
    return this.db
      .select()
      .from(securityIpReputation)
      .where(eq(securityIpReputation.ipAddress, ip))
      .limit(1);
  }

  overviewCounts(since: Date) {
    return Promise.all([
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(securityEvents)
        .where(gte(securityEvents.createdAt, since)),
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(securityFraudSignals)
        .where(eq(securityFraudSignals.status, 'open')),
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(securityThreatAlerts)
        .where(eq(securityThreatAlerts.status, 'open')),
      this.db
        .select({ count: sql<number>`count(*)::int` })
        .from(securityDataRequests)
        .where(eq(securityDataRequests.status, 'pending')),
    ]);
  }
}
