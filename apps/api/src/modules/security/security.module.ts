import { Module, forwardRef } from '@nestjs/common';
import { AuditModule } from '../audit/audit.module';
import { AuthModule } from '../auth/auth.module';
import { AdminAuthModule } from '../admin-auth/admin-auth.module';
import { SecurityController } from './security.controller';
import { SecurityService } from './security.service';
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
import { OauthEngineService } from './engines/oauth-engine.service';
import { MagicLinkEngineService } from './engines/magic-link-engine.service';
import { NativeIdTokenService } from './engines/native-id-token.service';
import { AbacEngineService } from './engines/abac-engine.service';
import { CaptchaProviderService } from './engines/captcha-provider.service';
import { VirusScannerService } from './engines/virus-scanner.service';
import { FieldEncryptionService } from './engines/field-encryption.service';
import { SecretsVaultService } from './engines/secrets-vault.service';
import { VelocityEngineService } from './engines/velocity-engine.service';
import { SecurityAlertDispatcherService } from './engines/security-alert-dispatcher.service';
import { DsarPipelineService } from './engines/dsar-pipeline.service';
import { PenTestChecklistService } from './engines/pen-test-checklist.service';

@Module({
  imports: [AuditModule, forwardRef(() => AuthModule), forwardRef(() => AdminAuthModule)],
  controllers: [SecurityController],
  providers: [
    SecurityService,
    SecurityRepository,
    SecurityAuditGatewayService,
    PermissionPolicyService,
    SessionGatewayService,
    FraudEngineService,
    BotProtectionService,
    ComplianceEngineService,
    ThreatEngineService,
    FileSecurityService,
    SecurityHeadersService,
    OauthEngineService,
    MagicLinkEngineService,
    NativeIdTokenService,
    AbacEngineService,
    CaptchaProviderService,
    VirusScannerService,
    FieldEncryptionService,
    SecretsVaultService,
    VelocityEngineService,
    SecurityAlertDispatcherService,
    DsarPipelineService,
    PenTestChecklistService,
  ],
  exports: [
    SecurityService,
    FraudEngineService,
    BotProtectionService,
    FileSecurityService,
    SecurityAuditGatewayService,
    ComplianceEngineService,
    ThreatEngineService,
    SecurityHeadersService,
    OauthEngineService,
    MagicLinkEngineService,
    NativeIdTokenService,
    AbacEngineService,
    CaptchaProviderService,
    VirusScannerService,
    FieldEncryptionService,
    SecretsVaultService,
    VelocityEngineService,
    SecurityAlertDispatcherService,
    DsarPipelineService,
    PenTestChecklistService,
  ],
})
export class SecurityModule {}
