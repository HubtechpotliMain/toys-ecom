import { Body, Controller, Delete, Get, Param, Patch, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID } from 'class-validator';
import { AdminOnly, RequirePermissions, RequireStepUp } from '../../common/decorators';
import { CurrentUser, ClientIp } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import type { AdminRequest } from '../../common/guards/admin-auth.guard';
import { RbacAdminService, type RbacActor } from './rbac-admin.service';
import { PermissionMatrixService } from './permission-matrix.service';

class CreateRoleDto {
  @IsString()
  name!: string;
  @IsOptional()
  @IsString()
  description?: string;
}

class UpdateRoleDto {
  @IsOptional()
  @IsString()
  name?: string;
  @IsOptional()
  @IsString()
  description?: string;
}

class CreatePermissionDto {
  @IsString()
  name!: string;
  @IsString()
  module!: string;
  @IsOptional()
  @IsString()
  description?: string;
}

class AssignPermissionDto {
  @IsUUID()
  roleId!: string;
  @IsUUID()
  permissionId!: string;
}

/**
 * Role and permission administration.
 *
 * Every mutating route requires `rbac:write` AND step-up re-authentication.
 * `rbac:write` is effectively the keys to the platform — anyone who can edit
 * role grants can reshape what every other permission means — so it is treated
 * as the most sensitive capability in the system, not as an ordinary write.
 *
 * Administrator account lifecycle (invite, disable, reset credentials) now
 * lives at `/v1/admin/admins`; see `AdminManagementController`. The
 * password-carrying `POST /admin/rbac/admins` endpoint was removed: no
 * administrator should ever choose or learn another's password.
 */
@ApiTags('admin-rbac')
@ApiBearerAuth()
@AdminOnly()
@Controller('admin/rbac')
export class RbacController {
  constructor(
    private readonly rbacAdmin: RbacAdminService,
    private readonly matrixService: PermissionMatrixService,
  ) {}

  private actor(user: JwtPayload, req: AdminRequest, ip?: string): RbacActor {
    return {
      id: user.sub,
      role: user.role,
      email: user.email,
      ipAddress: ip,
      userAgent: req.headers['user-agent'],
      requestId: (req.headers['x-request-id'] as string) || undefined,
      sessionId: req.adminSession?.id,
    };
  }

  @RequirePermissions('rbac:read')
  @Get('roles')
  listRoles() {
    return this.rbacAdmin.listRoles();
  }

  @RequirePermissions('rbac:write')
  @RequireStepUp()
  @Post('roles')
  createRole(
    @Body() dto: CreateRoleDto,
    @CurrentUser() user: JwtPayload,
    @ClientIp() ip: string,
    @Req() req: AdminRequest,
  ) {
    return this.rbacAdmin.createRole(dto.name, dto.description, this.actor(user, req, ip));
  }

  @RequirePermissions('rbac:write')
  @RequireStepUp()
  @Patch('roles/:id')
  updateRole(
    @Param('id') id: string,
    @Body() dto: UpdateRoleDto,
    @CurrentUser() user: JwtPayload,
    @ClientIp() ip: string,
    @Req() req: AdminRequest,
  ) {
    return this.rbacAdmin.updateRole(id, dto, this.actor(user, req, ip));
  }

  @RequirePermissions('rbac:write')
  @RequireStepUp()
  @Delete('roles/:id')
  deleteRole(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @ClientIp() ip: string,
    @Req() req: AdminRequest,
  ) {
    return this.rbacAdmin.deleteRole(id, this.actor(user, req, ip));
  }

  @RequirePermissions('rbac:read')
  @Get('permissions')
  listPermissions() {
    return this.rbacAdmin.listPermissions();
  }

  @RequirePermissions('rbac:write')
  @RequireStepUp()
  @Post('permissions')
  createPermission(
    @Body() dto: CreatePermissionDto,
    @CurrentUser() user: JwtPayload,
    @ClientIp() ip: string,
    @Req() req: AdminRequest,
  ) {
    return this.rbacAdmin.createPermission(
      dto.name,
      dto.module,
      dto.description,
      this.actor(user, req, ip),
    );
  }

  @RequirePermissions('rbac:write')
  @RequireStepUp()
  @Delete('permissions/:id')
  deletePermission(
    @Param('id') id: string,
    @CurrentUser() user: JwtPayload,
    @ClientIp() ip: string,
    @Req() req: AdminRequest,
  ) {
    return this.rbacAdmin.deletePermission(id, this.actor(user, req, ip));
  }

  @RequirePermissions('rbac:read')
  @Get('roles/:id/permissions')
  rolePermissions(@Param('id') id: string) {
    return this.rbacAdmin.getRolePermissions(id);
  }

  @RequirePermissions('rbac:write')
  @RequireStepUp()
  @Post('role-permissions')
  assignPermission(
    @Body() dto: AssignPermissionDto,
    @CurrentUser() user: JwtPayload,
    @ClientIp() ip: string,
    @Req() req: AdminRequest,
  ) {
    return this.rbacAdmin.assignPermission(
      dto.roleId,
      dto.permissionId,
      this.actor(user, req, ip),
    );
  }

  @RequirePermissions('rbac:write')
  @RequireStepUp()
  @Delete('role-permissions/:roleId/:permissionId')
  removePermission(
    @Param('roleId') roleId: string,
    @Param('permissionId') permissionId: string,
    @CurrentUser() user: JwtPayload,
    @ClientIp() ip: string,
    @Req() req: AdminRequest,
  ) {
    return this.rbacAdmin.removePermission(roleId, permissionId, this.actor(user, req, ip));
  }

  /**
   * The full permission matrix: what the code enforces, what the database can
   * grant, what each role actually has, and which administrators hold it.
   *
   * Read-only, and gated on `rbac:read` — the same permission that gates
   * reading roles and grants — because it describes the authorization model
   * itself. It is deliberately not visible to administrators who cannot already
   * see role configuration.
   */
  @RequirePermissions('rbac:read')
  @Get('matrix')
  matrix() {
    return this.matrixService.build();
  }

  /**
   * Retained for backward compatibility with the existing admin list screen.
   * Richer data (status, 2FA state, sessions, pending invitations) is available
   * from `GET /v1/admin/admins`.
   */
  @RequirePermissions('admins:read')
  @Get('admins')
  listAdmins() {
    return this.rbacAdmin.listAdmins();
  }
}
