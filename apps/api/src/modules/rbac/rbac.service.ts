import { Inject, Injectable } from '@nestjs/common';
import { eq, inArray } from 'drizzle-orm';
import {
  adminPermissions,
  adminRolePermissions,
  adminRoles,
  adminUsers,
  createDatabase,
  permissions,
  rolePermissions,
  users,
} from '@repo/database';
import { DRIZZLE, CACHE_TTL } from '../../common/constants';
import { RedisService } from '../../redis/redis.module';

@Injectable()
export class RbacService {
  constructor(
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
    private readonly redis: RedisService,
  ) {}

  private get db() {
    return this.drizzle.db;
  }

  async adminHasPermissions(
    adminUserId: string,
    required: string[],
    satisfies: (owned: string[], required: string) => boolean = (owned, perm) => owned.includes(perm),
  ): Promise<boolean> {
    if (await this.isSuperAdmin(adminUserId)) return true;
    const owned = await this.getAdminPermissions(adminUserId);
    return required.every((p) => satisfies(owned, p));
  }

  async isSuperAdmin(adminUserId: string): Promise<boolean> {
    const cacheKey = `admin:is_super:${adminUserId}`;
    const cached = await this.redis.getJson<boolean>(cacheKey);
    if (cached != null) return cached;

    const [row] = await this.db
      .select({ roleName: adminRoles.name })
      .from(adminUsers)
      .innerJoin(adminRoles, eq(adminUsers.roleId, adminRoles.id))
      .where(eq(adminUsers.id, adminUserId))
      .limit(1);
    const ok = row?.roleName === 'super_admin';
    await this.redis.setJson(cacheKey, ok, CACHE_TTL.MEDIUM);
    return ok;
  }

  async getAdminPermissions(adminUserId: string): Promise<string[]> {
    const cacheKey = `admin:permissions:${adminUserId}`;
    const cached = await this.redis.getJson<string[]>(cacheKey);
    if (cached) return cached;

    const [admin] = await this.db
      .select({ roleId: adminUsers.roleId, roleName: adminRoles.name })
      .from(adminUsers)
      .innerJoin(adminRoles, eq(adminUsers.roleId, adminRoles.id))
      .where(eq(adminUsers.id, adminUserId))
      .limit(1);
    if (!admin) return [];

    // Super admins are treated as having every registered permission.
    if (admin.roleName === 'super_admin') {
      const all = await this.db.select({ name: adminPermissions.name }).from(adminPermissions);
      const names = all.map((r) => r.name);
      await this.redis.setJson(cacheKey, names, CACHE_TTL.MEDIUM);
      return names;
    }

    const rows = await this.db
      .select({ name: adminPermissions.name })
      .from(adminRolePermissions)
      .innerJoin(adminPermissions, eq(adminRolePermissions.permissionId, adminPermissions.id))
      .where(eq(adminRolePermissions.roleId, admin.roleId));

    const names = rows.map((r) => r.name);
    await this.redis.setJson(cacheKey, names, CACHE_TTL.MEDIUM);
    return names;
  }

  async adminHasAnyPermission(adminUserId: string, permissions: string[]): Promise<boolean> {
    const owned = await this.getAdminPermissions(adminUserId);
    return permissions.some((p) => owned.includes(p));
  }

  async invalidateAdminPermissions(adminUserId: string) {
    await this.redis.del(`admin:permissions:${adminUserId}`);
    await this.redis.del(`admin:is_super:${adminUserId}`);
  }

  async getUserPermissions(userId: string): Promise<string[]> {
    const cacheKey = `user:permissions:${userId}`;
    const cached = await this.redis.getJson<string[]>(cacheKey);
    if (cached) return cached;

    const [user] = await this.db
      .select({ roleId: users.roleId })
      .from(users)
      .where(eq(users.id, userId))
      .limit(1);
    if (!user) return [];

    const rows = await this.db
      .select({ name: permissions.name })
      .from(rolePermissions)
      .innerJoin(permissions, eq(rolePermissions.permissionId, permissions.id))
      .where(eq(rolePermissions.roleId, user.roleId));

    const names = rows.map((r) => r.name);
    await this.redis.setJson(cacheKey, names, CACHE_TTL.MEDIUM);
    return names;
  }

  async userHasPermissions(userId: string, required: string[]): Promise<boolean> {
    const owned = await this.getUserPermissions(userId);
    return required.every((p) => owned.includes(p));
  }

  async invalidateUserPermissions(userId: string) {
    await this.redis.del(`user:permissions:${userId}`);
  }

  async getPermissionsByNames(names: string[]) {
    if (!names.length) return [];
    return this.db
      .select()
      .from(adminPermissions)
      .where(inArray(adminPermissions.name, names));
  }
}
