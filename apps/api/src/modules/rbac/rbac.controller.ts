import { Body, Controller, Delete, Get, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsEmail, IsOptional, IsString, IsUUID, MinLength } from 'class-validator';
import { AdminOnly, RequirePermissions } from '../../common/decorators';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import type { JwtPayload } from '../../common/decorators/current-user.decorator';
import { RbacAdminService } from './rbac-admin.service';

class CreateRoleDto {
  @IsString()
  name!: string;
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

class CreateAdminDto {
  @IsEmail()
  email!: string;
  @IsString()
  @MinLength(8)
  password!: string;
  @IsString()
  firstName!: string;
  @IsString()
  lastName!: string;
  @IsUUID()
  roleId!: string;
}

class UpdateAdminDto {
  @IsOptional()
  @IsString()
  firstName?: string;
  @IsOptional()
  @IsString()
  lastName?: string;
  @IsOptional()
  @IsUUID()
  roleId?: string;
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

@ApiTags('admin-rbac')
@ApiBearerAuth()
@AdminOnly()
@Controller('admin/rbac')
export class RbacController {
  constructor(private readonly rbacAdmin: RbacAdminService) {}

  @RequirePermissions('rbac:read')
  @Get('roles')
  listRoles() {
    return this.rbacAdmin.listRoles();
  }

  @RequirePermissions('rbac:write')
  @Post('roles')
  createRole(@Body() dto: CreateRoleDto) {
    return this.rbacAdmin.createRole(dto.name, dto.description);
  }

  @RequirePermissions('rbac:write')
  @Patch('roles/:id')
  updateRole(@Param('id') id: string, @Body() dto: CreateRoleDto) {
    return this.rbacAdmin.updateRole(id, dto);
  }

  @RequirePermissions('rbac:write')
  @Delete('roles/:id')
  deleteRole(@Param('id') id: string) {
    return this.rbacAdmin.deleteRole(id);
  }

  @RequirePermissions('rbac:read')
  @Get('permissions')
  listPermissions() {
    return this.rbacAdmin.listPermissions();
  }

  @RequirePermissions('rbac:write')
  @Post('permissions')
  createPermission(@Body() dto: CreatePermissionDto) {
    return this.rbacAdmin.createPermission(dto.name, dto.module, dto.description);
  }

  @RequirePermissions('rbac:write')
  @Delete('permissions/:id')
  deletePermission(@Param('id') id: string) {
    return this.rbacAdmin.deletePermission(id);
  }

  @RequirePermissions('rbac:read')
  @Get('roles/:id/permissions')
  rolePermissions(@Param('id') roleId: string) {
    return this.rbacAdmin.getRolePermissions(roleId);
  }

  @RequirePermissions('rbac:write')
  @Post('role-permissions')
  assignPermission(@Body() dto: AssignPermissionDto) {
    return this.rbacAdmin.assignPermission(dto.roleId, dto.permissionId);
  }

  @RequirePermissions('rbac:write')
  @Delete('role-permissions/:roleId/:permissionId')
  removePermission(
    @Param('roleId') roleId: string,
    @Param('permissionId') permissionId: string,
  ) {
    return this.rbacAdmin.removePermission(roleId, permissionId);
  }

  @RequirePermissions('admins:read')
  @Get('admins')
  listAdmins() {
    return this.rbacAdmin.listAdmins();
  }

  @RequirePermissions('admins:write')
  @Post('admins')
  createAdmin(@Body() dto: CreateAdminDto, @CurrentUser() admin: JwtPayload) {
    return this.rbacAdmin.createAdmin(dto, { id: admin.sub, role: admin.role });
  }

  @RequirePermissions('admins:write')
  @Patch('admins/:id')
  updateAdmin(@Param('id') id: string, @Body() dto: UpdateAdminDto, @CurrentUser() admin: JwtPayload) {
    return this.rbacAdmin.updateAdmin(id, dto, { id: admin.sub, role: admin.role });
  }
}
