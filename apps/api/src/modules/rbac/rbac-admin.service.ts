import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { RbacRepository } from './rbac.repository';
import { RbacService } from './rbac.service';
import { AuditService, type AuditActor } from '../audit/audit.service';
import { AUDIT_ACTIONS, AUDIT_MODULES } from '../audit/audit.events';

export interface RbacActor {
  id: string;
  role?: string;
  email?: string;
  ipAddress?: string;
  userAgent?: string;
  requestId?: string;
  sessionId?: string;
}

@Injectable()
export class RbacAdminService {
  constructor(
    private readonly repo: RbacRepository,
    private readonly rbac: RbacService,
    private readonly audit: AuditService,
  ) {}

  private auditActor(actor?: RbacActor): AuditActor {
    return {
      adminUserId: actor?.id,
      email: actor?.email,
      role: actor?.role,
      ipAddress: actor?.ipAddress,
      userAgent: actor?.userAgent,
      requestId: actor?.requestId,
      sessionId: actor?.sessionId,
    };
  }

  /**
   * Refuse any change to the caller's OWN role.
   *
   * This is the fix for the most serious finding in the security review: with
   * `rbac:write` alone, an administrator could call
   * `POST /admin/rbac/role-permissions` targeting their own role and attach any
   * permission in the system to themselves — `payments:write`, `admins:write`,
   * anything. The previous guard only blocked assigning the `super_admin`
   * ROLE, so an attacker never needed the role at all; they simply granted
   * themselves its permissions one at a time.
   *
   * Editing your own role's permission set is now refused outright, for
   * everyone including a Super Admin. A Super Admin who genuinely needs to
   * change their own role's grants can do it through another Super Admin — the
   * two-person requirement is the point.
   */
  private async assertNotSelfRole(roleId: string, actor?: RbacActor, action = 'modify') {
    if (!actor?.id) return;
    const [row] = await this.repo.findAdminRoleId(actor.id);
    if (row?.roleId === roleId) {
      throw new ForbiddenException(
        `You cannot ${action} the permissions of the role assigned to your own account. Ask another Super Admin.`,
      );
    }
  }

  listRoles() {
    return this.repo.listRoles();
  }

  async createRole(name: string, description: string | undefined, actor?: RbacActor) {
    const [role] = await this.repo.createRole({ name, description });
    await this.audit.record(this.auditActor(actor), {
      action: AUDIT_ACTIONS.ROLE_CREATED,
      entityType: 'admin_role',
      entityId: role?.id,
      module: AUDIT_MODULES.RBAC,
      newValues: { name, description },
    });
    return role;
  }

  async updateRole(
    id: string,
    data: { name?: string; description?: string },
    actor?: RbacActor,
  ) {
    const [before] = await this.repo.findRoleById(id);
    const [role] = await this.repo.updateRole(id, data);
    if (!role) throw new NotFoundException('Role not found');
    await this.audit.recordChange(this.auditActor(actor), {
      action: AUDIT_ACTIONS.ROLE_UPDATED,
      entityType: 'admin_role',
      entityId: id,
      module: AUDIT_MODULES.RBAC,
      before: before as unknown as Record<string, unknown>,
      after: role as unknown as Record<string, unknown>,
    });
    return role;
  }

  async deleteRole(id: string, actor?: RbacActor) {
    await this.assertNotSelfRole(id, actor, 'delete');
    const [role] = await this.repo.findRoleById(id);
    if (role?.name === 'super_admin') {
      throw new ForbiddenException('The super_admin role cannot be deleted.');
    }
    const admins = await this.repo.invalidateRoleAdmins(id);
    if (admins.length) throw new BadRequestException('Cannot delete role with assigned admins');
    await this.repo.deleteRole(id);
    await this.audit.record(this.auditActor(actor), {
      action: AUDIT_ACTIONS.ROLE_DELETED,
      entityType: 'admin_role',
      entityId: id,
      module: AUDIT_MODULES.RBAC,
      oldValues: { name: role?.name },
    });
    return { message: 'Role deleted' };
  }

  listPermissions() {
    return this.repo.listPermissions();
  }

  async createPermission(
    name: string,
    module: string,
    description: string | undefined,
    actor?: RbacActor,
  ) {
    const [perm] = await this.repo.createPermission({
      name,
      module,
      description: description ?? name,
    });
    await this.audit.record(this.auditActor(actor), {
      action: AUDIT_ACTIONS.PERMISSION_CREATED,
      entityType: 'admin_permission',
      entityId: perm?.id,
      module: AUDIT_MODULES.RBAC,
      newValues: { name, module },
    });
    return perm;
  }

  async deletePermission(id: string, actor?: RbacActor) {
    const [perm] = await this.repo.findPermissionById(id);
    await this.repo.deletePermission(id);
    await this.audit.record(this.auditActor(actor), {
      action: AUDIT_ACTIONS.PERMISSION_DELETED,
      entityType: 'admin_permission',
      entityId: id,
      module: AUDIT_MODULES.RBAC,
      oldValues: { name: perm?.name },
    });
    return { message: 'Permission deleted' };
  }

  async assignPermission(roleId: string, permissionId: string, actor?: RbacActor) {
    await this.assertNotSelfRole(roleId, actor, 'grant');

    const [permission] = await this.repo.findPermissionById(permissionId);
    if (!permission) throw new BadRequestException('Permission not found');
    const [role] = await this.repo.findRoleById(roleId);
    if (!role) throw new BadRequestException('Role not found');

    await this.repo.assignPermission(roleId, permissionId);
    const admins = await this.repo.invalidateRoleAdmins(roleId);
    await Promise.all(admins.map((a) => this.rbac.invalidateAdminPermissions(a.id)));

    await this.audit.record(this.auditActor(actor), {
      action: AUDIT_ACTIONS.ROLE_PERMISSION_GRANTED,
      entityType: 'admin_role',
      entityId: roleId,
      module: AUDIT_MODULES.RBAC,
      newValues: {
        roleName: role.name,
        permission: permission.name,
        affectedAdmins: admins.length,
      },
    });
    return { message: 'Permission assigned' };
  }

  async removePermission(roleId: string, permissionId: string, actor?: RbacActor) {
    // Removing a permission from your own role is not an escalation, but it is
    // a change to your own authority and must not be self-serviceable either —
    // the symmetry keeps the rule simple to reason about and to audit.
    await this.assertNotSelfRole(roleId, actor, 'revoke');

    const [permission] = await this.repo.findPermissionById(permissionId);
    const [role] = await this.repo.findRoleById(roleId);

    await this.repo.removePermission(roleId, permissionId);
    const admins = await this.repo.invalidateRoleAdmins(roleId);
    await Promise.all(admins.map((a) => this.rbac.invalidateAdminPermissions(a.id)));

    await this.audit.record(this.auditActor(actor), {
      action: AUDIT_ACTIONS.ROLE_PERMISSION_REVOKED,
      entityType: 'admin_role',
      entityId: roleId,
      module: AUDIT_MODULES.RBAC,
      oldValues: { roleName: role?.name, permission: permission?.name },
      newValues: { affectedAdmins: admins.length },
    });
    return { message: 'Permission removed' };
  }

  getRolePermissions(roleId: string) {
    return this.repo.findRolePermissions(roleId);
  }

  listAdmins() {
    return this.repo.listAdmins();
  }
}
