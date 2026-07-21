import { Injectable } from '@nestjs/common';
import { SecurityRepository } from './security.repository';
import { SecurityAuditGatewayService } from './engines/security-audit-gateway.service';
import { PermissionPolicyService } from './engines/permission-policy.service';
import { SessionGatewayService } from './engines/session-gateway.service';
import { FraudEngineService } from './engines/fraud-engine.service';
import { BotProtectionService } from './engines/bot-protection.service';
import { ComplianceEngineService } from './engines/compliance-engine.service';
import { ThreatEngineService } from './engines/threat-engine.service';
import { FileSecurityService } from './engines/file-security.service';
import { SecurityHeadersService } from './engines/security-headers.service';
import { AbacEngineService } from './engines/abac-engine.service';
import { CaptchaProviderService } from './engines/captcha-provider.service';
import { SecretsVaultService } from './engines/secrets-vault.service';
import { VelocityEngineService } from './engines/velocity-engine.service';
import { SecurityAlertDispatcherService } from './engines/security-alert-dispatcher.service';
import { DsarPipelineService } from './engines/dsar-pipeline.service';
import { PenTestChecklistService } from './engines/pen-test-checklist.service';
import { FieldEncryptionService } from './engines/field-encryption.service';
import type { FraudCheckInput } from './engines/fraud-engine.service';

@Injectable()
export class SecurityService {
  constructor(
    private readonly repo: SecurityRepository,
    private readonly auditGateway: SecurityAuditGatewayService,
    private readonly permissions: PermissionPolicyService,
    private readonly sessions: SessionGatewayService,
    private readonly fraud: FraudEngineService,
    private readonly bot: BotProtectionService,
    private readonly compliance: ComplianceEngineService,
    private readonly threats: ThreatEngineService,
    private readonly files: FileSecurityService,
    private readonly headers: SecurityHeadersService,
    private readonly abac: AbacEngineService,
    private readonly captcha: CaptchaProviderService,
    private readonly secrets: SecretsVaultService,
    private readonly velocity: VelocityEngineService,
    private readonly alerts: SecurityAlertDispatcherService,
    private readonly dsar: DsarPipelineService,
    private readonly penTest: PenTestChecklistService,
    private readonly fieldCrypto: FieldEncryptionService,
  ) {}

  async getOverview() {
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [events, fraudOpen, threatsOpen, dsarPending] = await this.repo.overviewCounts(since);
    const eventBreakdown = await this.repo.countEventsSince(since);
    await this.threats.scanFailedLogins();

    return {
      windowHours: 24,
      events24h: events[0]?.count ?? 0,
      openFraudSignals: fraudOpen[0]?.count ?? 0,
      openThreats: threatsOpen[0]?.count ?? 0,
      pendingDataRequests: dsarPending[0]?.count ?? 0,
      eventBreakdown,
      pipeline: [
        'API Gateway',
        'Authentication',
        'Permission Engine (RBAC)',
        'Security Middleware',
        'Business Module',
        'Audit / Fraud / Monitoring',
      ],
    };
  }

  // --- Sessions ---
  listCustomerSessions(userId: string) {
    return this.sessions.listCustomer(userId);
  }
  listAdminSessions(adminId: string) {
    return this.sessions.listAdmin(adminId);
  }
  revokeCustomerSession(userId: string, sessionId: string, actorId?: string) {
    return this.sessions.revokeCustomer(userId, sessionId, actorId);
  }
  revokeAdminSession(adminId: string, sessionId: string, actorId?: string) {
    return this.sessions.revokeAdmin(adminId, sessionId, actorId);
  }
  forceLogoutCustomer(userId: string, actorId?: string) {
    return this.sessions.forceLogoutCustomer(userId, actorId);
  }

  // --- Permissions / Policies ---
  permissionCatalog() {
    return this.permissions.catalog();
  }
  listPolicies() {
    return this.permissions.listPolicies();
  }
  updatePolicy(slug: string, config: Record<string, unknown>, isActive?: boolean) {
    return this.permissions.updatePolicy(slug, config, isActive);
  }

  // --- Audit ---
  listSecurityEvents(opts?: Parameters<SecurityAuditGatewayService['list']>[0]) {
    return this.auditGateway.list(opts);
  }
  listClassicAudit(opts?: Parameters<SecurityAuditGatewayService['listClassicAudit']>[0]) {
    return this.auditGateway.listClassicAudit(opts);
  }
  recordEvent(input: Parameters<SecurityAuditGatewayService['record']>[0]) {
    return this.auditGateway.record(input);
  }

  // --- Fraud ---
  evaluateFraud(input: FraudCheckInput) {
    return this.fraud.evaluate(input);
  }
  listFraud(status?: string) {
    return this.fraud.list(status);
  }
  resolveFraud(id: string, adminId: string) {
    return this.fraud.resolve(id, adminId);
  }

  // --- Bot ---
  botChallenge(...args: Parameters<BotProtectionService['shouldChallenge']>) {
    return this.bot.shouldChallenge(...args);
  }

  // --- Compliance ---
  complianceOverview() {
    return this.compliance.getComplianceOverview();
  }
  recordConsent(...args: Parameters<ComplianceEngineService['recordConsent']>) {
    return this.compliance.recordConsent(...args);
  }
  listConsents(userId?: string) {
    return this.compliance.listConsents(userId);
  }
  createDataRequest(...args: Parameters<ComplianceEngineService['createDataRequest']>) {
    return this.compliance.createDataRequest(...args);
  }
  listDataRequests(status?: string) {
    return this.compliance.listDataRequests(status);
  }
  processDataRequest(...args: Parameters<ComplianceEngineService['processDataRequest']>) {
    return this.compliance.processDataRequest(...args);
  }

  // --- Threats ---
  listThreats(status?: string) {
    return this.threats.list(status);
  }
  raiseThreat(...args: Parameters<ThreatEngineService['raise']>) {
    return this.threats.raise(...args);
  }
  acknowledgeThreat(id: string, adminId: string) {
    return this.threats.acknowledge(id, adminId);
  }
  scanThreats() {
    return this.threats.scanFailedLogins();
  }

  // --- Files / Headers ---
  validateUpload(...args: Parameters<FileSecurityService['validateUpload']>) {
    return this.files.validateUpload(...args);
  }
  resolveSecurityHeaders() {
    return this.headers.resolveHeaders();
  }

  // --- Phase 18 completion ---
  evaluateAbac(...args: Parameters<AbacEngineService['evaluate']>) {
    return this.abac.evaluate(...args);
  }
  listAbacPolicies() {
    return this.abac.listPolicies();
  }
  upsertAbacPolicy(...args: Parameters<AbacEngineService['upsertPolicy']>) {
    return this.abac.upsertPolicy(...args);
  }
  captchaConfig() {
    return this.captcha.getPublicConfig();
  }
  verifyCaptcha(token?: string, ip?: string) {
    return this.bot.verifyCaptcha(token, ip);
  }
  listSecrets() {
    return this.secrets.listMeta();
  }
  putSecret(...args: Parameters<SecretsVaultService['put']>) {
    return this.secrets.put(...args);
  }
  deleteSecret(keyName: string, adminId?: string) {
    return this.secrets.remove(keyName, adminId);
  }
  listAlertChannels() {
    return this.alerts.listChannels();
  }
  upsertAlertChannel(...args: Parameters<SecurityAlertDispatcherService['upsertChannel']>) {
    return this.alerts.upsertChannel(...args);
  }
  dispatchAlert(...args: Parameters<SecurityAlertDispatcherService['dispatch']>) {
    return this.alerts.dispatch(...args);
  }
  completeExport(requestId: string, adminId: string) {
    return this.dsar.completeExport(requestId, adminId);
  }
  executeHardDelete(requestId: string, adminId: string) {
    return this.dsar.executeHardDelete(requestId, adminId);
  }
  penTestSummary() {
    return this.penTest.summary();
  }
  updatePenTest(...args: Parameters<PenTestChecklistService['updateStatus']>) {
    return this.penTest.updateStatus(...args);
  }
  encryptPii(...args: Parameters<FieldEncryptionService['encryptObject']>) {
    return this.fieldCrypto.encryptObject(...args);
  }
  getVelocity() {
    return this.velocity;
  }
}
