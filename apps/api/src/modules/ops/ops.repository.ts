import { Inject, Injectable } from '@nestjs/common';
import { and, desc, eq, inArray } from 'drizzle-orm';
import {
  createDatabase,
  opsAlerts,
  opsBackupJobs,
  opsDeployments,
  opsEnvironments,
  opsHealthSnapshots,
  opsIncidents,
} from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class OpsRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}

  private get db() {
    return this.drizzle.db;
  }

  listEnvironments() {
    return this.db
      .select()
      .from(opsEnvironments)
      .where(eq(opsEnvironments.isActive, true))
      .orderBy(opsEnvironments.tier);
  }

  createDeployment(data: {
    environment: string;
    service: string;
    strategy?: string;
    status?: string;
    version?: string;
    commitSha?: string;
    branch?: string;
    imageTag?: string;
    triggeredBy?: string;
    triggerSource?: string;
    previousDeploymentId?: string;
    rollbackOf?: string;
    metadata?: Record<string, unknown>;
  }) {
    return this.db
      .insert(opsDeployments)
      .values({
        environment: data.environment,
        service: data.service,
        strategy: data.strategy ?? 'rolling',
        status: data.status ?? 'pending',
        version: data.version,
        commitSha: data.commitSha,
        branch: data.branch,
        imageTag: data.imageTag,
        triggeredBy: data.triggeredBy,
        triggerSource: data.triggerSource ?? 'ci',
        previousDeploymentId: data.previousDeploymentId,
        rollbackOf: data.rollbackOf,
        metadata: data.metadata ?? {},
        startedAt: new Date(),
      })
      .returning();
  }

  updateDeployment(
    id: string,
    data: Partial<{
      status: string;
      finishedAt: Date;
      durationMs: number;
      verification: Record<string, unknown>;
      metadata: Record<string, unknown>;
      imageTag: string;
    }>,
  ) {
    return this.db
      .update(opsDeployments)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(opsDeployments.id, id))
      .returning();
  }

  getDeployment(id: string) {
    return this.db.select().from(opsDeployments).where(eq(opsDeployments.id, id)).limit(1);
  }

  listDeployments(opts: { environment?: string; service?: string; limit?: number } = {}) {
    const conditions = [];
    if (opts.environment) conditions.push(eq(opsDeployments.environment, opts.environment));
    if (opts.service) conditions.push(eq(opsDeployments.service, opts.service));
    return this.db
      .select()
      .from(opsDeployments)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(opsDeployments.createdAt))
      .limit(opts.limit ?? 50);
  }

  latestSuccessful(environment: string, service: string) {
    return this.db
      .select()
      .from(opsDeployments)
      .where(
        and(
          eq(opsDeployments.environment, environment),
          eq(opsDeployments.service, service),
          eq(opsDeployments.status, 'success'),
        ),
      )
      .orderBy(desc(opsDeployments.createdAt))
      .limit(1);
  }

  createBackup(data: {
    backupType: string;
    environment: string;
    schedule?: string;
    status?: string;
    metadata?: Record<string, unknown>;
  }) {
    return this.db
      .insert(opsBackupJobs)
      .values({
        backupType: data.backupType,
        environment: data.environment,
        schedule: data.schedule ?? 'manual',
        status: data.status ?? 'pending',
        metadata: data.metadata ?? {},
        startedAt: new Date(),
      })
      .returning();
  }

  updateBackup(
    id: string,
    data: Partial<{
      status: string;
      storageUri: string;
      sizeBytes: number;
      checksum: string;
      verified: boolean;
      finishedAt: Date;
      errorMessage: string;
      metadata: Record<string, unknown>;
    }>,
  ) {
    return this.db
      .update(opsBackupJobs)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(opsBackupJobs.id, id))
      .returning();
  }

  listBackups(opts: { limit?: number; backupType?: string } = {}) {
    const conditions = [];
    if (opts.backupType) conditions.push(eq(opsBackupJobs.backupType, opts.backupType));
    return this.db
      .select()
      .from(opsBackupJobs)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(opsBackupJobs.createdAt))
      .limit(opts.limit ?? 50);
  }

  createIncident(data: {
    title: string;
    severity?: string;
    service?: string;
    environment?: string;
    metadata?: Record<string, unknown>;
  }) {
    return this.db
      .insert(opsIncidents)
      .values({
        title: data.title,
        severity: data.severity ?? 'medium',
        service: data.service,
        environment: data.environment,
        timeline: [{ at: new Date().toISOString(), event: 'created' }],
        metadata: data.metadata ?? {},
      })
      .returning();
  }

  getIncident(id: string) {
    return this.db.select().from(opsIncidents).where(eq(opsIncidents.id, id)).limit(1);
  }

  updateIncident(
    id: string,
    data: Partial<{
      status: string;
      severity: string;
      acknowledgedAt: Date;
      resolvedAt: Date;
      rootCause: string;
      postMortem: string;
      timeline: Array<Record<string, unknown>>;
      metadata: Record<string, unknown>;
    }>,
  ) {
    return this.db
      .update(opsIncidents)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(opsIncidents.id, id))
      .returning();
  }

  listIncidents(opts: { status?: string; limit?: number } = {}) {
    const conditions = [];
    if (opts.status) conditions.push(eq(opsIncidents.status, opts.status));
    return this.db
      .select()
      .from(opsIncidents)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(opsIncidents.createdAt))
      .limit(opts.limit ?? 50);
  }

  openIncidents() {
    return this.db
      .select()
      .from(opsIncidents)
      .where(inArray(opsIncidents.status, ['open', 'acknowledged', 'investigating', 'mitigated']))
      .orderBy(desc(opsIncidents.createdAt))
      .limit(100);
  }

  createAlert(data: {
    alertKey: string;
    title: string;
    severity?: string;
    service?: string;
    environment?: string;
    message?: string;
    fingerprint?: string;
    metadata?: Record<string, unknown>;
  }) {
    return this.db
      .insert(opsAlerts)
      .values({
        alertKey: data.alertKey,
        title: data.title,
        severity: data.severity ?? 'warning',
        service: data.service,
        environment: data.environment,
        message: data.message,
        fingerprint: data.fingerprint,
        metadata: data.metadata ?? {},
      })
      .returning();
  }

  resolveAlert(id: string) {
    return this.db
      .update(opsAlerts)
      .set({ status: 'resolved', resolvedAt: new Date(), updatedAt: new Date() })
      .where(eq(opsAlerts.id, id))
      .returning();
  }

  listAlerts(opts: { status?: string; limit?: number } = {}) {
    const conditions = [];
    if (opts.status) conditions.push(eq(opsAlerts.status, opts.status));
    return this.db
      .select()
      .from(opsAlerts)
      .where(conditions.length ? and(...conditions) : undefined)
      .orderBy(desc(opsAlerts.createdAt))
      .limit(opts.limit ?? 50);
  }

  saveHealthSnapshot(data: {
    environment: string;
    overallStatus: string;
    checks: Record<string, unknown>;
    latencyMs?: number;
  }) {
    return this.db
      .insert(opsHealthSnapshots)
      .values({
        environment: data.environment,
        overallStatus: data.overallStatus,
        checks: data.checks,
        latencyMs: data.latencyMs,
      })
      .returning();
  }

  latestHealth(environment = 'production') {
    return this.db
      .select()
      .from(opsHealthSnapshots)
      .where(eq(opsHealthSnapshots.environment, environment))
      .orderBy(desc(opsHealthSnapshots.createdAt))
      .limit(1);
  }
}
