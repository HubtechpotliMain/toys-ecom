import { Injectable, Inject, NotFoundException, Logger } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import {
  createDatabase,
  securityDataRequests,
  securityConsentRecords,
  users,
  oauthIdentities,
  magicLinkTokens,
} from '@repo/database';
import { DRIZZLE } from '../../../common/constants';
import { SecurityAuditGatewayService } from './security-audit-gateway.service';
import { FieldEncryptionService } from './field-encryption.service';

/**
 * DSAR pipeline — automated export packaging + account hard-delete workflow.
 */
@Injectable()
export class DsarPipelineService {
  private readonly logger = new Logger(DsarPipelineService.name);

  constructor(
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
    private readonly audit: SecurityAuditGatewayService,
    private readonly fieldCrypto: FieldEncryptionService,
  ) {}

  private get db() {
    return this.drizzle.db;
  }

  async buildExportPackage(requestId: string) {
    const [req] = await this.db
      .select()
      .from(securityDataRequests)
      .where(eq(securityDataRequests.id, requestId))
      .limit(1);
    if (!req) throw new NotFoundException('Data request not found');
    if (req.requestType !== 'export') {
      throw new NotFoundException('Not an export request');
    }

    const userId = req.userId;
    let userRow = null;
    let consents: unknown[] = [];
    let oauth: unknown[] = [];

    if (userId) {
      const [u] = await this.db.select().from(users).where(eq(users.id, userId)).limit(1);
      if (u) {
        userRow = this.fieldCrypto.decryptObject({
          id: u.id,
          email: u.email,
          firstName: u.firstName,
          lastName: u.lastName,
          phone: u.phone,
          status: u.status,
          createdAt: u.createdAt,
        } as Record<string, unknown>);
      }
      consents = await this.db
        .select()
        .from(securityConsentRecords)
        .where(eq(securityConsentRecords.userId, userId));
      oauth = await this.db
        .select({
          provider: oauthIdentities.provider,
          email: oauthIdentities.email,
          createdAt: oauthIdentities.createdAt,
        })
        .from(oauthIdentities)
        .where(eq(oauthIdentities.userId, userId));
    }

    const packagePayload = {
      exportedAt: new Date().toISOString(),
      requestId: req.id,
      email: req.email,
      subject: userRow,
      consents,
      oauthIdentities: oauth,
      note: 'Khilona Junction DSAR export package (GDPR/DPDP)',
    };

    await this.db
      .update(securityDataRequests)
      .set({
        status: 'processing',
        payload: { ...((req.payload as object) ?? {}), exportPackage: packagePayload },
        updatedAt: new Date(),
      })
      .where(eq(securityDataRequests.id, requestId));

    return packagePayload;
  }

  async completeExport(requestId: string, adminId: string) {
    const pkg = await this.buildExportPackage(requestId);
    await this.db
      .update(securityDataRequests)
      .set({
        status: 'completed',
        processedAt: new Date(),
        processedBy: adminId,
        updatedAt: new Date(),
      })
      .where(eq(securityDataRequests.id, requestId));

    await this.audit.record({
      eventType: 'high_risk_action',
      severity: 'high',
      actorType: 'admin',
      actorId: adminId,
      targetType: 'data_request',
      targetId: requestId,
      payload: { action: 'dsar.export.completed' },
      mirrorAdminAudit: true,
      adminAction: 'compliance.export.complete',
    });

    return pkg;
  }

  /**
   * Hard-delete pipeline: anonymize/remove user PII and related security records.
   * Orders/payments retained as anonymized financial records where legally required.
   */
  async executeHardDelete(requestId: string, adminId: string) {
    const [req] = await this.db
      .select()
      .from(securityDataRequests)
      .where(eq(securityDataRequests.id, requestId))
      .limit(1);
    if (!req) throw new NotFoundException('Data request not found');
    if (req.requestType !== 'deletion') {
      throw new NotFoundException('Not a deletion request');
    }

    const userId = req.userId;
    const steps: string[] = [];

    if (userId) {
      await this.db.delete(oauthIdentities).where(eq(oauthIdentities.userId, userId));
      steps.push('oauth_identities_deleted');

      await this.db.delete(securityConsentRecords).where(eq(securityConsentRecords.userId, userId));
      steps.push('consents_deleted');

      await this.db
        .delete(magicLinkTokens)
        .where(eq(magicLinkTokens.email, req.email.toLowerCase()));
      steps.push('magic_links_purged');

      const anonymizedEmail = `deleted-${userId.slice(0, 8)}@anonymized.local`;
      await this.db
        .update(users)
        .set({
          email: anonymizedEmail,
          firstName: 'Deleted',
          lastName: 'User',
          phone: null,
          passwordHash: null,
          googleId: null,
          status: 'deleted',
          updatedAt: new Date(),
        })
        .where(eq(users.id, userId));
      steps.push('user_anonymized');
    }

    await this.db
      .update(securityDataRequests)
      .set({
        status: 'completed',
        processedAt: new Date(),
        processedBy: adminId,
        payload: { steps },
        notes: 'Hard-delete pipeline completed',
        updatedAt: new Date(),
      })
      .where(eq(securityDataRequests.id, requestId));

    await this.audit.record({
      eventType: 'high_risk_action',
      severity: 'critical',
      actorType: 'admin',
      actorId: adminId,
      targetType: 'data_request',
      targetId: requestId,
      payload: { action: 'dsar.deletion.completed', steps },
      mirrorAdminAudit: true,
      adminAction: 'compliance.deletion.complete',
    });

    this.logger.log(`DSAR hard-delete completed for request ${requestId}`);
    return { completed: true, steps };
  }
}
