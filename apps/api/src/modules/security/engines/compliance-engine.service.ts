import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import {
  CONSENT_TYPES,
  DATA_REQUEST_TYPES,
  type ConsentType,
  type DataRequestType,
} from '../security.constants';
import { SecurityRepository } from '../security.repository';
import { SecurityAuditGatewayService } from './security-audit-gateway.service';
import { PermissionPolicyService } from './permission-policy.service';

@Injectable()
export class ComplianceEngineService {
  private readonly logger = new Logger(ComplianceEngineService.name);

  constructor(
    private readonly repo: SecurityRepository,
    private readonly audit: SecurityAuditGatewayService,
    private readonly policies: PermissionPolicyService,
  ) {}

  consentTypes() {
    return CONSENT_TYPES;
  }

  async recordConsent(input: {
    userId?: string;
    guestId?: string;
    consentType: ConsentType | string;
    granted: boolean;
    source?: string;
    ipAddress?: string;
  }) {
    if (!(CONSENT_TYPES as readonly string[]).includes(input.consentType)) {
      throw new BadRequestException(`Invalid consent type: ${input.consentType}`);
    }
    const retention = await this.policies.getPolicyConfig<{ consentVersion?: string }>('data-retention', {
      consentVersion: '1.0',
    });
    const version = retention?.consentVersion ?? '1.0';
    let row: Awaited<ReturnType<SecurityRepository['insertConsent']>>[number] | undefined;
    try {
      [row] = await this.repo.insertConsent({
        ...input,
        version,
      });
    } catch (err) {
      // Consent logging must never break the storefront (it fires 3x on every banner
      // interaction, before/during login). Log and degrade gracefully instead of 500ing —
      // the client already treats this call as fire-and-forget.
      this.logger.warn(`Failed to record consent: ${(err as Error).message}`);
      return { consentType: input.consentType, granted: input.granted, recorded: false };
    }
    await this.audit.record({
      eventType: 'consent_updated',
      severity: 'info',
      actorType: input.userId ? 'customer' : 'guest',
      actorId: input.userId ?? input.guestId,
      ipAddress: input.ipAddress,
      payload: { consentType: input.consentType, granted: input.granted },
    });
    return row;
  }

  listConsents(userId?: string) {
    return this.repo.listConsents({ userId, limit: 200 });
  }

  async createDataRequest(input: {
    userId?: string;
    email: string;
    requestType: DataRequestType | string;
    payload?: Record<string, unknown>;
  }) {
    if (!(DATA_REQUEST_TYPES as readonly string[]).includes(input.requestType)) {
      throw new BadRequestException(`Invalid request type: ${input.requestType}`);
    }
    const [row] = await this.repo.insertDataRequest(input);
    await this.audit.record({
      eventType:
        input.requestType === 'export' ? 'data_export_requested' : 'data_deletion_requested',
      severity: 'medium',
      actorType: 'customer',
      actorId: input.userId,
      targetType: 'data_request',
      targetId: row?.id,
      payload: { email: input.email, requestType: input.requestType },
    });
    return row;
  }

  listDataRequests(status?: string) {
    return this.repo.listDataRequests({ status, limit: 100 });
  }

  async processDataRequest(id: string, adminId: string, status: 'completed' | 'rejected', notes?: string) {
    const [row] = await this.repo.processDataRequest(id, adminId, status, notes);
    await this.audit.record({
      eventType: 'high_risk_action',
      severity: 'high',
      actorType: 'admin',
      actorId: adminId,
      targetType: 'data_request',
      targetId: id,
      payload: { status, notes },
      mirrorAdminAudit: true,
      adminAction: `compliance.data_request.${status}`,
    });
    return row;
  }

  async getComplianceOverview() {
    const retention = await this.policies.getPolicy('data-retention');
    const pending = await this.repo.listDataRequests({ status: 'pending', limit: 20 });
    const recentConsents = await this.repo.listConsents({ limit: 20 });
    return {
      frameworks: ['GDPR', 'DPDP'],
      retentionPolicy: retention?.config ?? null,
      pendingRequests: pending.length,
      recentConsents: recentConsents.slice(0, 10),
      pending,
      documents: [
        { slug: 'privacy_policy', title: 'Privacy Policy' },
        { slug: 'terms_of_service', title: 'Terms of Service' },
        { slug: 'cookie_policy', title: 'Cookie Policy' },
      ],
    };
  }
}
