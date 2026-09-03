import { Module, forwardRef } from '@nestjs/common';
import { AdminAuthController } from './admin-auth.controller';
import { AdminManagementController } from './admin-management.controller';
import { AdminAuthRepository } from './admin-auth.repository';
import { AdminSecurityRepository } from './admin-security.repository';
import { AdminAuthService } from './admin-auth.service';
import { AdminSessionService } from './admin-session.service';
import { AdminTotpService } from './admin-totp.service';
import { AdminTwoFactorService } from './admin-2fa.service';
import { AdminPasswordService } from './admin-password.service';
import { AdminInvitationService } from './admin-invitation.service';
import { AdminSecurityMailService } from './admin-security-mail.service';
import { AdminBootstrapService } from './admin-bootstrap.service';
import { AdminStepUpService } from './admin-step-up.service';
import { AdminManagementService } from './admin-management.service';
import { AuthModule } from '../auth/auth.module';

/**
 * `AdminSessionService` and `AdminAuthRepository` are exported because the
 * global guards (`AdminAuthGuard`, `StepUpGuard`) depend on them. `RbacService`
 * and `RbacRepository` come from the global `RbacModule`, and `AuditService`
 * from the global `AuditModule`, so neither needs importing here.
 */
@Module({
  imports: [forwardRef(() => AuthModule)],
  controllers: [AdminAuthController, AdminManagementController],
  providers: [
    AdminAuthService,
    AdminAuthRepository,
    AdminSecurityRepository,
    AdminSessionService,
    AdminTotpService,
    AdminTwoFactorService,
    AdminPasswordService,
    AdminInvitationService,
    AdminSecurityMailService,
    AdminBootstrapService,
    AdminStepUpService,
    AdminManagementService,
  ],
  exports: [
    AdminAuthService,
    AdminAuthRepository,
    AdminSessionService,
    AdminTotpService,
    AdminSecurityRepository,
  ],
})
export class AdminAuthModule {}
