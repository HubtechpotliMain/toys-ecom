import { Inject, Injectable } from '@nestjs/common';
import { asc, eq } from 'drizzle-orm';
import {
  adminPermissions,
  adminRolePermissions,
  adminRoles,
  adminUsers,
  createDatabase,
} from '@repo/database';
import { DRIZZLE } from '../../common/constants';
import { permissionSatisfied } from '../../common/rbac/permission-aliases';
import {
  PermissionRegistryService,
  type RegisteredPermission,
} from './permission-registry.service';

/**
 * The permission matrix, assembled rather than declared.
 *
 * Three things have to agree for an administrator to reach a page:
 *
 *   1. the route's `@RequirePermissions(...)`  — what the guard demands
 *   2. a row in `admin_permissions`            — whether the slug is grantable
 *   3. a row in `admin_role_permissions`       — whether this role has it
 *
 * When they disagree the symptom is a 403 with no explanation of which link
 * broke. This service reports all three side by side, so the answer is visible
 * instead of deduced. Nothing in the shape of the matrix is hardcoded: the
 * columns come from the decorators, the rows from the database.
 */

export type PermissionGap =
  /** Enforced by a route but absent from `admin_permissions` — ungrantable. */
  | 'missing_in_database'
  /** Grantable, and no route requires it — dead grant, or a route was removed. */
  | 'unused_by_code';

export interface MatrixPermission {
  name: string;
  module: string;
  action: string;
  /** Present in `admin_permissions`, i.e. the RBAC UI can grant it. */
  grantable: boolean;
  /** Routes that demand it — the justification for granting it. */
  routes: string[];
  gap: PermissionGap | null;
}

export interface MatrixRole {
  id: string;
  name: string;
  description: string | null;
  /** Super admins bypass the grant table entirely (PermissionsGuard). */
  isSuperAdmin: boolean;
  /** Slugs actually granted to the role, before alias resolution. */
  granted: string[];
  /** Slugs the role effectively satisfies, alias resolution included. */
  effective: string[];
  adminCount: number;
}

export interface MatrixAdmin {
  id: string;
  email: string;
  name: string;
  roleId: string;
  roleName: string;
  status: string;
  isActive: boolean;
}

export interface PermissionMatrix {
  permissions: MatrixPermission[];
  roles: MatrixRole[];
  admins: MatrixAdmin[];
  /**
   * Routes the guard denies to everyone because they declare nothing. Surfaced
   * because they are indistinguishable from a permission problem from outside.
   */
  undeclaredRoutes: string[];
  summary: {
    enforcedPermissions: number;
    grantablePermissions: number;
    missingInDatabase: number;
    unusedByCode: number;
    undeclaredRoutes: number;
  };
}

@Injectable()
export class PermissionMatrixService {
  constructor(
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
    private readonly registry: PermissionRegistryService,
  ) {}

  private get db() {
    return this.drizzle.db;
  }

  async build(): Promise<PermissionMatrix> {
    const enforced = this.registry.getPermissions();

    const [dbPermissions, roles, grants, admins] = await Promise.all([
      this.db
        .select({ id: adminPermissions.id, name: adminPermissions.name })
        .from(adminPermissions),
      this.db
        .select({
          id: adminRoles.id,
          name: adminRoles.name,
          description: adminRoles.description,
        })
        .from(adminRoles)
        .orderBy(asc(adminRoles.name)),
      this.db
        .select({
          roleId: adminRolePermissions.roleId,
          permissionName: adminPermissions.name,
        })
        .from(adminRolePermissions)
        .innerJoin(
          adminPermissions,
          eq(adminRolePermissions.permissionId, adminPermissions.id),
        ),
      this.db
        .select({
          id: adminUsers.id,
          email: adminUsers.email,
          firstName: adminUsers.firstName,
          lastName: adminUsers.lastName,
          roleId: adminUsers.roleId,
          roleName: adminRoles.name,
          status: adminUsers.status,
          isActive: adminUsers.isActive,
        })
        .from(adminUsers)
        .innerJoin(adminRoles, eq(adminUsers.roleId, adminRoles.id))
        .orderBy(asc(adminUsers.email)),
    ]);

    const grantable = new Set(dbPermissions.map((p) => p.name));
    const enforcedNames = new Set(enforced.map((p) => p.name));

    const permissions: MatrixPermission[] = enforced.map((p) =>
      this.toMatrixPermission(p, grantable.has(p.name)),
    );

    // Rows that exist in the database but no route asks for. Kept visible
    // rather than filtered away: a grant nothing enforces is either a leftover
    // from a deleted route or a slug someone typed by hand, and both are worth
    // seeing before anyone assigns them.
    for (const row of dbPermissions) {
      if (enforcedNames.has(row.name)) continue;
      const [module, ...rest] = row.name.split(':');
      permissions.push({
        name: row.name,
        module: module ?? row.name,
        action: rest.join(':') || 'access',
        grantable: true,
        routes: [],
        gap: 'unused_by_code',
      });
    }
    permissions.sort(
      (a, b) => a.module.localeCompare(b.module) || a.name.localeCompare(b.name),
    );

    const grantsByRole = new Map<string, string[]>();
    for (const g of grants) {
      const list = grantsByRole.get(g.roleId) ?? [];
      list.push(g.permissionName);
      grantsByRole.set(g.roleId, list);
    }

    const adminCounts = new Map<string, number>();
    for (const a of admins) {
      adminCounts.set(a.roleId, (adminCounts.get(a.roleId) ?? 0) + 1);
    }

    const allEnforced = [...enforcedNames];
    const matrixRoles: MatrixRole[] = roles.map((role) => {
      const isSuperAdmin = role.name === 'super_admin';
      const granted = (grantsByRole.get(role.id) ?? []).sort();
      return {
        id: role.id,
        name: role.name,
        description: role.description,
        isSuperAdmin,
        granted,
        // Alias-aware, so a database still holding the legacy `products.read`
        // shows as satisfying `catalog:read` — the same answer the guard gives.
        // Super admins short-circuit the grant table in PermissionsGuard, so
        // showing their granted rows here would understate what they can do.
        effective: isSuperAdmin
          ? allEnforced.slice().sort()
          : allEnforced.filter((name) => permissionSatisfied(granted, name)).sort(),
        adminCount: adminCounts.get(role.id) ?? 0,
      };
    });

    const missingInDatabase = permissions.filter((p) => p.gap === 'missing_in_database').length;
    const unusedByCode = permissions.filter((p) => p.gap === 'unused_by_code').length;
    const undeclaredRoutes = this.registry.getUndeclaredRoutes().map((r) => r.handler);

    return {
      permissions,
      roles: matrixRoles,
      admins: admins.map((a) => ({
        id: a.id,
        email: a.email,
        name: `${a.firstName} ${a.lastName}`.trim(),
        roleId: a.roleId,
        roleName: a.roleName,
        status: a.status,
        isActive: a.isActive,
      })),
      undeclaredRoutes,
      summary: {
        enforcedPermissions: enforced.length,
        grantablePermissions: grantable.size,
        missingInDatabase,
        unusedByCode,
        undeclaredRoutes: undeclaredRoutes.length,
      },
    };
  }

  private toMatrixPermission(
    p: RegisteredPermission,
    grantable: boolean,
  ): MatrixPermission {
    return {
      name: p.name,
      module: p.module,
      action: p.action,
      grantable,
      routes: [...new Set(p.routes.map((r) => r.handler))].sort(),
      gap: grantable ? null : 'missing_in_database',
    };
  }
}
