import { Inject, Injectable } from '@nestjs/common';
import { and, eq, inArray } from 'drizzle-orm';
import { hashSync } from 'bcryptjs';
import {
  adminPermissions,
  adminRolePermissions,
  adminRoles,
  adminUsers,
  createDatabase,
} from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class RbacRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}

  private get db() {
    return this.drizzle.db;
  }

  listRoles() {
    return this.db.select().from(adminRoles).orderBy(adminRoles.name);
  }

  findRoleById(id: string) {
    return this.db.select().from(adminRoles).where(eq(adminRoles.id, id)).limit(1);
  }

  createRole(data: typeof adminRoles.$inferInsert) {
    return this.db.insert(adminRoles).values(data).returning();
  }

  updateRole(id: string, data: Partial<typeof adminRoles.$inferInsert>) {
    return this.db
      .update(adminRoles)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(adminRoles.id, id))
      .returning();
  }

  deleteRole(id: string) {
    return this.db.delete(adminRoles).where(eq(adminRoles.id, id));
  }

  listPermissions() {
    return this.db.select().from(adminPermissions).orderBy(adminPermissions.module);
  }

  createPermission(data: typeof adminPermissions.$inferInsert) {
    return this.db.insert(adminPermissions).values(data).returning();
  }

  deletePermission(id: string) {
    return this.db.delete(adminPermissions).where(eq(adminPermissions.id, id));
  }

  assignPermission(roleId: string, permissionId: string) {
    return this.db
      .insert(adminRolePermissions)
      .values({ roleId, permissionId })
      .onConflictDoNothing()
      .returning();
  }

  removePermission(roleId: string, permissionId: string) {
    return this.db
      .delete(adminRolePermissions)
      .where(
        and(
          eq(adminRolePermissions.roleId, roleId),
          eq(adminRolePermissions.permissionId, permissionId),
        ),
      );
  }

  listAdmins() {
    return this.db
      .select({
        id: adminUsers.id,
        email: adminUsers.email,
        firstName: adminUsers.firstName,
        lastName: adminUsers.lastName,
        roleId: adminUsers.roleId,
        isActive: adminUsers.isActive,
        lastLoginAt: adminUsers.lastLoginAt,
        createdAt: adminUsers.createdAt,
      })
      .from(adminUsers);
  }

  createAdmin(data: typeof adminUsers.$inferInsert) {
    return this.db.insert(adminUsers).values(data).returning();
  }

  updateAdmin(id: string, data: Partial<typeof adminUsers.$inferInsert>) {
    return this.db
      .update(adminUsers)
      .set({ ...data, updatedAt: new Date() })
      .where(eq(adminUsers.id, id))
      .returning();
  }

  findRolePermissions(roleId: string) {
    return this.db
      .select({ id: adminPermissions.id, name: adminPermissions.name, module: adminPermissions.module })
      .from(adminRolePermissions)
      .innerJoin(adminPermissions, eq(adminRolePermissions.permissionId, adminPermissions.id))
      .where(eq(adminRolePermissions.roleId, roleId));
  }

  hashPassword(password: string) {
    return hashSync(password, 12);
  }

  findAdminsByRole(roleId: string) {
    return this.db.select({ id: adminUsers.id }).from(adminUsers).where(eq(adminUsers.roleId, roleId));
  }

  invalidateRoleAdmins(roleId: string) {
    return this.findAdminsByRole(roleId);
  }

  findPermissionsByIds(ids: string[]) {
    if (!ids.length) return [];
    return this.db.select().from(adminPermissions).where(inArray(adminPermissions.id, ids));
  }

  /** The role currently assigned to an admin — used to block self-escalation. */
  findAdminRoleId(adminUserId: string) {
    return this.db
      .select({ roleId: adminUsers.roleId })
      .from(adminUsers)
      .where(eq(adminUsers.id, adminUserId))
      .limit(1);
  }

  findPermissionById(id: string) {
    return this.db.select().from(adminPermissions).where(eq(adminPermissions.id, id)).limit(1);
  }
}
