import { Body, Controller, Delete, Get, Param, Patch, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsEmail, IsIn, IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';
import {
  AdminOnly,
  NoPermissionRequired,
  RequirePermissions,
  RequireStepUp,
} from '../../common/decorators';
import { ClientIp, CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import type { AdminRequest } from '../../common/guards/admin-auth.guard';
import { AdminManagementService } from './admin-management.service';
import { AdminPasswordService } from './admin-password.service';
import { AdminTwoFactorService } from './admin-2fa.service';

class InviteAdminDto {
  @IsEmail()
  email!: string;
  @IsString()
  @MaxLength(100)
  firstName!: string;
  @IsString()
  @MaxLength(100)
  lastName!: string;
  @IsUUID()
  roleId!: string;
}

class ChangeRoleDto {
  @IsUUID()
  roleId!: string;
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

class SetStatusDto {
  @IsIn(['active', 'suspended', 'disabled'])
  status!: 'active' | 'suspended' | 'disabled';
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

class ReasonDto {
  @IsOptional()
  @IsString()
  @MaxLength(500)
  reason?: string;
}

/**
 * Super Admin management of administrator accounts.
 *
 * Every mutating route carries BOTH a permission requirement and
 * `@RequireStepUp()`. Holding `admins:write` is not on its own sufficient to
 * reset someone's second factor or change their role — the actor must also
 * have re-proved their own password and authenticator within the last few
 * minutes, on this device.
 */
@ApiTags('admin-management')
@ApiBearerAuth()
@AdminOnly()
@Controller('admin/admins')
export class AdminManagementController {
  constructor(
    private readonly management: AdminManagementService,
    private readonly passwords: AdminPasswordService,
    private readonly twoFactor: AdminTwoFactorService,
  ) {}

  private meta(req: AdminRequest, ip?: string) {
    return {
      ip,
      userAgent: req.headers['user-agent'],
      requestId: (req.headers['x-request-id'] as string) || undefined,
    };
  }

  private actor(user: JwtPayload) {
    return { id: user.sub, email: user.email, role: user.role };
  }

  @RequirePermissions('admins:read')
  @Get()
  list() {
    return this.management.list();
  }

  @RequirePermissions('admins:read')
  @Get(':id/security')
  security(@Param('id') id: string) {
    return this.management.securityOverview(id);
  }

  @RequirePermissions('admins:read')
  @Get(':id/sessions')
  sessions(@Param('id') id: string) {
    return this.management.listSessions(id);
  }

  // ─── Invitations ───────────────────────────────────────────────────────────

  @RequirePermissions('admins:write')
  @RequireStepUp()
  @Post('invite')
  invite(
    @Body() dto: InviteAdminDto,
    @CurrentUser() user: JwtPayload,
    @ClientIp() ip: string,
    @Req() req: AdminRequest,
  ) {
    return this.management.invite(dto, this.actor(user), this.meta(req, ip));
  }

  @RequirePermissions('admins:write')
  @Post(':id/invite/resend')
  resendInvite(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @ClientIp() ip: string,
    @Req() req: AdminRequest,
  ) {
    return this.management.resendInvitation(id, this.actor(user), this.meta(req, ip));
  }

  @RequirePermissions('admins:write')
  @RequireStepUp()
  @Delete(':id/invite')
  cancelInvite(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @ClientIp() ip: string,
    @Req() req: AdminRequest,
  ) {
    return this.management.cancelInvitation(id, this.actor(user), this.meta(req, ip));
  }

  // ─── Role and status ───────────────────────────────────────────────────────

  @RequirePermissions('rbac:write')
  @RequireStepUp()
  @Patch(':id/role')
  changeRole(
    @Param('id') id: string,
    @Body() dto: ChangeRoleDto,
    @CurrentUser() user: JwtPayload,
    @ClientIp() ip: string,
    @Req() req: AdminRequest,
  ) {
    return this.management.changeRole(
      id,
      dto.roleId,
      this.actor(user),
      this.meta(req, ip),
      dto.reason,
    );
  }

  @RequirePermissions('admins:write')
  @RequireStepUp()
  @Patch(':id/status')
  setStatus(
    @Param('id') id: string,
    @Body() dto: SetStatusDto,
    @CurrentUser() user: JwtPayload,
    @ClientIp() ip: string,
    @Req() req: AdminRequest,
  ) {
    return this.management.setStatus(
      id,
      dto.status,
      this.actor(user),
      this.meta(req, ip),
      dto.reason,
    );
  }

  // ─── Credential recovery on behalf of another admin ────────────────────────

  @RequirePermissions('admins:write')
  @RequireStepUp()
  @Post(':id/reset-password')
  resetPassword(
    @Param('id') id: string,
    @Body() dto: ReasonDto,
    @CurrentUser() user: JwtPayload,
    @ClientIp() ip: string,
    @Req() req: AdminRequest,
  ) {
    return this.passwords.forceReset(id, this.actor(user), this.meta(req, ip), dto.reason);
  }

  @RequirePermissions('admins:write')
  @RequireStepUp()
  @Post(':id/reset-2fa')
  resetTwoFactor(
    @Param('id') id: string,
    @Body() dto: ReasonDto,
    @CurrentUser() user: JwtPayload,
    @ClientIp() ip: string,
    @Req() req: AdminRequest,
  ) {
    return this.twoFactor.resetTwoFactorFor(
      id,
      this.actor(user),
      this.meta(req, ip),
      dto.reason,
    );
  }

  // ─── Sessions ──────────────────────────────────────────────────────────────

  @RequirePermissions('admins:write')
  @RequireStepUp()
  @Post(':id/sessions/revoke-all')
  revokeAllSessions(
    @Param('id') id: string,
    @Body() dto: ReasonDto,
    @CurrentUser() user: JwtPayload,
    @ClientIp() ip: string,
    @Req() req: AdminRequest,
  ) {
    return this.management.revokeAllSessions(
      id,
      this.actor(user),
      this.meta(req, ip),
      dto.reason,
    );
  }

  @RequirePermissions('admins:write')
  @Delete(':id/sessions/:sessionId')
  revokeSession(
    @Param('id') id: string,
    @Param('sessionId') sessionId: string,
    @CurrentUser() user: JwtPayload,
    @ClientIp() ip: string,
    @Req() req: AdminRequest,
  ) {
    return this.management.revokeSession(id, sessionId, this.actor(user), this.meta(req, ip));
  }

  /**
   * Roles available when inviting or re-roling.
   *
   * Gated by `admins:read` rather than `rbac:read`: choosing a role from a list
   * is part of managing administrators, and requiring the RBAC-editing
   * permission just to populate a dropdown would push people toward granting
   * `rbac:read` far more widely than they should.
   */
  @RequirePermissions('admins:read')
  @Get('meta/roles')
  roles() {
    return this.management.listAssignableRoles();
  }
}
