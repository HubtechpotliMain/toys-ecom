import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { RbacRepository } from './rbac.repository';
import { RbacService } from './rbac.service';

export interface RbacActor {
  id: string;
  role?: string;
}

@Injectable()
export class RbacAdminService {
  constructor(
    private readonly repo: RbacRepository,
    private readonly rbac: RbacService,
  ) {}

  listRoles() {
    return this.repo.listRoles();
  }

  async createRole(name: string, description?: string) {
    const [role] = await this.repo.createRole({ name, description });
    return role;
  }

  async updateRole(id: string, data: { name?: string; description?: string }) {
    const [role] = await this.repo.updateRole(id, data);
    if (!role) throw new NotFoundException('Role not found');
    return role;
  }

  async deleteRole(id: string) {
    const admins = await this.repo.invalidateRoleAdmins(id);
    if (admins.length) throw new BadRequestException('Cannot delete role with assigned admins');
    await this.repo.deleteRole(id);
    return { message: 'Role deleted' };
  }

  listPermissions() {
    return this.repo.listPermissions();
  }

  async createPermission(name: string, module: string, description?: string) {
    const [perm] = await this.repo.createPermission({ name, module, description: description ?? name });
    return perm;
  }

  async deletePermission(id: string) {
    await this.repo.deletePermission(id);
    return { message: 'Permission deleted' };
  }

  async assignPermission(roleId: string, permissionId: string) {
    await this.repo.assignPermission(roleId, permissionId);
    const admins = await this.repo.invalidateRoleAdmins(roleId);
    await Promise.all(admins.map((a) => this.rbac.invalidateAdminPermissions(a.id)));
    return { message: 'Permission assigned' };
  }

  async removePermission(roleId: string, permissionId: string) {
    await this.repo.removePermission(roleId, permissionId);
    const admins = await this.repo.invalidateRoleAdmins(roleId);
    await Promise.all(admins.map((a) => this.rbac.invalidateAdminPermissions(a.id)));
    return { message: 'Permission removed' };
  }

  getRolePermissions(roleId: string) {
    return this.repo.findRolePermissions(roleId);
  }

  listAdmins() {
    return this.repo.listAdmins();
  }

  /**
   * Only a super_admin caller may grant the super_admin role — otherwise any
   * admin holding just the `admins:write` permission could create or
   * promote an account to super_admin, a privilege-escalation path.
   */
  private async assertMayGrantRole(roleId: string, actor?: RbacActor) {
    if (actor?.role === 'super_admin') return;
    const [role] = await this.repo.findRoleById(roleId);
    if (role?.name === 'super_admin') {
      throw new ForbiddenException('Only a super_admin can assign the super_admin role');
    }
  }

  async createAdmin(
    data: {
      email: string;
      password: string;
      firstName: string;
      lastName: string;
      roleId: string;
    },
    actor?: RbacActor,
  ) {
    await this.assertMayGrantRole(data.roleId, actor);
    const [admin] = await this.repo.createAdmin({
      email: data.email.toLowerCase(),
      passwordHash: this.repo.hashPassword(data.password),
      firstName: data.firstName,
      lastName: data.lastName,
      roleId: data.roleId,
      isActive: true,
    });
    return { id: admin!.id, email: admin!.email, firstName: admin!.firstName, lastName: admin!.lastName };
  }

  async updateAdmin(
    id: string,
    data: { firstName?: string; lastName?: string; roleId?: string; isActive?: boolean },
    actor?: RbacActor,
  ) {
    if (data.roleId) await this.assertMayGrantRole(data.roleId, actor);
    // Guard against self-lockout: an admin deactivating their own account or
    // changing their own role away from super_admin, via this endpoint,
    // could leave the panel with nobody able to manage admins/roles.
    if (actor?.id && actor.id === id) {
      if (data.isActive === false) {
        throw new BadRequestException('You cannot deactivate your own admin account');
      }
      if (data.roleId && actor.role === 'super_admin') {
        const [nextRole] = await this.repo.findRoleById(data.roleId);
        if (nextRole?.name !== 'super_admin') {
          throw new BadRequestException('You cannot remove your own super_admin role');
        }
      }
    }
    const [admin] = await this.repo.updateAdmin(id, data);
    if (!admin) throw new NotFoundException('Admin not found');
    await this.rbac.invalidateAdminPermissions(id);
    return admin;
  }
}
