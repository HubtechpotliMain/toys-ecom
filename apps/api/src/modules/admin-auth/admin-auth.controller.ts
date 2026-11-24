import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { IsEmail, IsOptional, IsString, Length, MaxLength, MinLength } from 'class-validator';
import { AdminOnly, NoPermissionRequired, Public, SkipCsrf } from '../../common/decorators';
import { ClientIp, CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import type { AdminRequest } from '../../common/guards/admin-auth.guard';
import { AdminAuthService } from './admin-auth.service';
import { AdminTwoFactorService } from './admin-2fa.service';
import { AdminPasswordService } from './admin-password.service';
import { AdminInvitationService } from './admin-invitation.service';
import { AdminBootstrapService } from './admin-bootstrap.service';
import { AdminStepUpService } from './admin-step-up.service';
import { AuthCookieService } from '../auth/auth-cookie.service';
import { ADMIN_PASSWORD_MAX_LENGTH, ADMIN_PASSWORD_MIN_LENGTH } from './admin-password.policy';

// ─── DTOs ────────────────────────────────────────────────────────────────────

class AdminLoginDto {
  @IsEmail()
  email!: string;
  @IsString()
  @MaxLength(ADMIN_PASSWORD_MAX_LENGTH)
  password!: string;
}

class MfaVerifyDto {
  @IsString()
  mfaToken!: string;
  @IsString()
  @Length(6, 10)
  code!: string;
}

class RecoveryVerifyDto {
  @IsString()
  mfaToken!: string;
  @IsString()
  @Length(8, 32)
  recoveryCode!: string;
}

class MfaTokenDto {
  @IsString()
  mfaToken!: string;
}

class NewPasswordDto {
  @IsString()
  @MinLength(ADMIN_PASSWORD_MIN_LENGTH)
  @MaxLength(ADMIN_PASSWORD_MAX_LENGTH)
  password!: string;
}

class AdminChangePasswordDto {
  @IsString()
  currentPassword!: string;
  @IsString()
  @MinLength(ADMIN_PASSWORD_MIN_LENGTH)
  @MaxLength(ADMIN_PASSWORD_MAX_LENGTH)
  newPassword!: string;
}

class ForgotPasswordDto {
  @IsEmail()
  email!: string;
}

class ResetPasswordDto {
  @IsString()
  token!: string;
  @IsString()
  @MinLength(ADMIN_PASSWORD_MIN_LENGTH)
  @MaxLength(ADMIN_PASSWORD_MAX_LENGTH)
  password!: string;
}

class AcceptInvitationDto {
  @IsString()
  token!: string;
  @IsString()
  @MinLength(ADMIN_PASSWORD_MIN_LENGTH)
  @MaxLength(ADMIN_PASSWORD_MAX_LENGTH)
  password!: string;
}

class StepUpDto {
  @IsString()
  password!: string;
  @IsString()
  @Length(6, 10)
  code!: string;
}

class RegenerateCodesDto {
  @IsString()
  password!: string;
  @IsString()
  @Length(6, 10)
  code!: string;
}

class BootstrapDto {
  @IsEmail()
  email!: string;
  @IsString()
  @MinLength(ADMIN_PASSWORD_MIN_LENGTH)
  @MaxLength(ADMIN_PASSWORD_MAX_LENGTH)
  password!: string;
  @IsString()
  @MaxLength(100)
  firstName!: string;
  @IsString()
  @MaxLength(100)
  lastName!: string;
  @IsString()
  token!: string;
}

class LogoutDto {
  @IsOptional()
  @IsString()
  sessionToken?: string;
}

/**
 * Admin authentication endpoints.
 *
 * There is no registration route. The only ways an admin account comes into
 * existence are the one-time bootstrap (which refuses once any admin exists)
 * and a Super Admin invitation.
 *
 * Every write route carries an explicit throttle. Limits are per IP via the
 * global throttler and additionally per account inside the services, so an
 * attacker cannot rotate IPs to brute-force one mailbox, and cannot lock every
 * administrator out by hammering one address either.
 */
@ApiTags('admin-auth')
@Controller('admin/auth')
export class AdminAuthController {
  constructor(
    private readonly adminAuth: AdminAuthService,
    private readonly twoFactor: AdminTwoFactorService,
    private readonly passwords: AdminPasswordService,
    private readonly invitations: AdminInvitationService,
    private readonly bootstrap: AdminBootstrapService,
    private readonly stepUp: AdminStepUpService,
    private readonly cookies: AuthCookieService,
  ) {}

  private meta(req: AdminRequest, ip?: string) {
    return {
      ip,
      userAgent: req.headers['user-agent'],
      requestId: (req.headers['x-request-id'] as string) || undefined,
    };
  }

  private sessionCookie(req: AdminRequest): string | undefined {
    return req.cookies?.[AuthCookieService.ADMIN_REFRESH_COOKIE] as string | undefined;
  }

  // ─── Bootstrap ─────────────────────────────────────────────────────────────

  @Public()
  @NoPermissionRequired()
  @Get('bootstrap/status')
  bootstrapStatus() {
    return this.bootstrap.status();
  }

  @Public()
  @NoPermissionRequired()
  @Throttle({ default: { ttl: 3600_000, limit: 5 } })
  @Post('bootstrap')
  async bootstrapFirstAdmin(
    @Body() dto: BootstrapDto,
    @ClientIp() ip: string,
    @Req() req: AdminRequest,
  ) {
    return this.bootstrap.bootstrap(dto, this.meta(req, ip));
  }

  // ─── Sign-in: step 1 (password) ────────────────────────────────────────────

  @Public()
  @NoPermissionRequired()
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @Post('login')
  async login(@Body() dto: AdminLoginDto, @ClientIp() ip: string, @Req() req: AdminRequest) {
    // Deliberately returns no cookie and no access token: the password alone
    // never produces an authenticated session.
    return this.adminAuth.login(dto.email, dto.password, this.meta(req, ip));
  }

  // ─── Sign-in: step 2 (second factor) ───────────────────────────────────────

  @Public()
  @NoPermissionRequired()
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @Post('mfa/verify')
  async verifyMfa(
    @Body() dto: MfaVerifyDto,
    @ClientIp() ip: string,
    @Req() req: AdminRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.adminAuth.verifyMfa(dto.mfaToken, dto.code, this.meta(req, ip));
    this.cookies.setAdminRefreshCookie(res, result.tokens.sessionToken, result.sessionTtlMs);
    return result;
  }

  @Public()
  @NoPermissionRequired()
  @Throttle({ default: { ttl: 300_000, limit: 5 } })
  @Post('mfa/recovery')
  async verifyRecovery(
    @Body() dto: RecoveryVerifyDto,
    @ClientIp() ip: string,
    @Req() req: AdminRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.adminAuth.verifyRecoveryCode(
      dto.mfaToken,
      dto.recoveryCode,
      this.meta(req, ip),
    );
    this.cookies.setAdminRefreshCookie(res, result.tokens.sessionToken, result.sessionTtlMs);
    return result;
  }

  // ─── Mandatory enrolment ───────────────────────────────────────────────────

  @Public()
  @NoPermissionRequired()
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @Post('mfa/setup/start')
  startEnrolment(@Body() dto: MfaTokenDto) {
    return this.twoFactor.beginEnrolment(dto.mfaToken);
  }

  @Public()
  @NoPermissionRequired()
  @Throttle({ default: { ttl: 60_000, limit: 10 } })
  @Post('mfa/setup/verify')
  async completeEnrolment(
    @Body() dto: MfaVerifyDto,
    @ClientIp() ip: string,
    @Req() req: AdminRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.twoFactor.completeEnrolment(
      dto.mfaToken,
      dto.code,
      this.meta(req, ip),
    );
    this.cookies.setAdminRefreshCookie(res, result.tokens.sessionToken, result.sessionTtlMs);
    return result;
  }

  // ─── Session lifecycle ─────────────────────────────────────────────────────

  @Public()
  @NoPermissionRequired()
  @SkipCsrf()
  @Post('refresh')
  async refresh(
    @ClientIp() ip: string,
    @Req() req: AdminRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token = this.sessionCookie(req);
    if (!token) throw new UnauthorizedException('Admin session token required');

    const result = await this.adminAuth.refresh(token, this.meta(req, ip));

    // Only re-set the cookie when a NEW credential was actually minted. On the
    // concurrent-replay path the winning request already set the current value;
    // writing a stale one here is what produces spurious sign-outs.
    if (result.rotated && result.tokens.sessionToken && result.sessionTtlUntil) {
      const remainingMs = result.sessionTtlUntil.getTime() - Date.now();
      this.cookies.setAdminRefreshCookie(res, result.tokens.sessionToken, Math.max(remainingMs, 0));
    } else {
      this.cookies.setCsrfCookie(res);
    }
    return { tokens: result.tokens };
  }

  @ApiBearerAuth()
  @AdminOnly()
  @NoPermissionRequired()
  @Get('me')
  me(@CurrentUser() user: JwtPayload) {
    return this.adminAuth.me(user.sub);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @NoPermissionRequired()
  @Post('logout')
  async logout(
    @CurrentUser() user: JwtPayload,
    @Body() body: LogoutDto,
    @ClientIp() ip: string,
    @Req() req: AdminRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    const token = body.sessionToken || this.sessionCookie(req);
    const result = await this.adminAuth.logout(token, this.meta(req, ip), user.sub);
    this.cookies.clearAdminCookies(res);
    return result;
  }

  /** Sign-out that still works once the access token has expired. */
  @Public()
  @NoPermissionRequired()
  @Post('logout-cookie')
  async logoutCookie(
    @ClientIp() ip: string,
    @Req() req: AdminRequest,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.adminAuth.logout(this.sessionCookie(req), this.meta(req, ip));
    this.cookies.clearAdminCookies(res);
    return { ok: true };
  }

  @ApiBearerAuth()
  @AdminOnly()
  @NoPermissionRequired()
  @Get('sessions')
  sessions(@CurrentUser() user: JwtPayload, @Req() req: AdminRequest) {
    return this.adminAuth.listSessions(user.sub, req.adminSession?.id);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @NoPermissionRequired()
  @Delete('sessions/:id')
  revoke(
    @CurrentUser() user: JwtPayload,
    @Param('id') id: string,
    @ClientIp() ip: string,
    @Req() req: AdminRequest,
  ) {
    return this.adminAuth.revokeSession(user.sub, id, this.meta(req, ip));
  }

  @ApiBearerAuth()
  @AdminOnly()
  @NoPermissionRequired()
  @Post('sessions/revoke-others')
  revokeOthers(
    @CurrentUser() user: JwtPayload,
    @ClientIp() ip: string,
    @Req() req: AdminRequest,
  ) {
    const sessionId = req.adminSession?.id;
    if (!sessionId) throw new BadRequestException('Session context unavailable');
    return this.adminAuth.revokeOtherSessions(user.sub, sessionId, this.meta(req, ip));
  }

  // ─── Password ──────────────────────────────────────────────────────────────

  @ApiBearerAuth()
  @AdminOnly()
  @NoPermissionRequired()
  @Throttle({ default: { ttl: 300_000, limit: 5 } })
  @Post('change-password')
  changePassword(
    @CurrentUser() user: JwtPayload,
    @Body() dto: AdminChangePasswordDto,
    @ClientIp() ip: string,
    @Req() req: AdminRequest,
  ) {
    return this.passwords.changePassword(
      user.sub,
      dto.currentPassword,
      dto.newPassword,
      this.meta(req, ip),
      req.adminSession?.id,
    );
  }

  @Public()
  @NoPermissionRequired()
  @Throttle({ default: { ttl: 900_000, limit: 5 } })
  @Post('forgot-password')
  forgotPassword(
    @Body() dto: ForgotPasswordDto,
    @ClientIp() ip: string,
    @Req() req: AdminRequest,
  ) {
    return this.passwords.requestReset(dto.email, this.meta(req, ip));
  }

  @Public()
  @NoPermissionRequired()
  @Throttle({ default: { ttl: 900_000, limit: 10 } })
  @Post('reset-password')
  resetPassword(
    @Body() dto: ResetPasswordDto,
    @ClientIp() ip: string,
    @Req() req: AdminRequest,
  ) {
    return this.passwords.completeReset(dto.token, dto.password, this.meta(req, ip));
  }

  // ─── Invitation acceptance ─────────────────────────────────────────────────

  @Public()
  @NoPermissionRequired()
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @Get('invitation')
  inspectInvitation(@Req() req: AdminRequest) {
    const token = req.query?.token;
    if (typeof token !== 'string' || !token) {
      throw new BadRequestException('Invitation token required');
    }
    return this.invitations.inspect(token);
  }

  @Public()
  @NoPermissionRequired()
  @Throttle({ default: { ttl: 900_000, limit: 10 } })
  @Post('invitation/accept')
  acceptInvitation(
    @Body() dto: AcceptInvitationDto,
    @ClientIp() ip: string,
    @Req() req: AdminRequest,
  ) {
    return this.invitations.accept(dto.token, dto.password, this.meta(req, ip));
  }

  // ─── Two-factor management (authenticated) ─────────────────────────────────

  @ApiBearerAuth()
  @AdminOnly()
  @NoPermissionRequired()
  @Get('mfa/status')
  mfaStatus(@CurrentUser() user: JwtPayload) {
    return this.twoFactor.status(user.sub);
  }

  @ApiBearerAuth()
  @AdminOnly()
  @NoPermissionRequired()
  @Throttle({ default: { ttl: 300_000, limit: 5 } })
  @Post('mfa/recovery-codes/regenerate')
  regenerateRecoveryCodes(
    @CurrentUser() user: JwtPayload,
    @Body() dto: RegenerateCodesDto,
    @ClientIp() ip: string,
    @Req() req: AdminRequest,
  ) {
    return this.twoFactor.regenerateRecoveryCodes(
      user.sub,
      dto.password,
      dto.code,
      this.meta(req, ip),
    );
  }

  // ─── Step-up re-authentication ─────────────────────────────────────────────

  /**
   * Re-prove password + authenticator to unlock sensitive operations for the
   * next few minutes on THIS device session only.
   */
  @ApiBearerAuth()
  @AdminOnly()
  @NoPermissionRequired()
  @Throttle({ default: { ttl: 300_000, limit: 10 } })
  @Post('step-up')
  stepUpVerify(
    @CurrentUser() user: JwtPayload,
    @Body() dto: StepUpDto,
    @ClientIp() ip: string,
    @Req() req: AdminRequest,
  ) {
    const sessionId = req.adminSession?.id;
    if (!sessionId) throw new BadRequestException('Session context unavailable');
    return this.stepUp.verify(user.sub, sessionId, dto.password, dto.code, this.meta(req, ip));
  }

  @ApiBearerAuth()
  @AdminOnly()
  @NoPermissionRequired()
  @Get('step-up/status')
  stepUpStatus(@Req() req: AdminRequest) {
    return this.stepUp.status(req.adminSession?.stepUpVerifiedAt ?? null);
  }
}

export { NewPasswordDto };
