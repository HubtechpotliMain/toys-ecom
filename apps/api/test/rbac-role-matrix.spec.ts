import { describe, expect, it, vi } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PermissionsGuard } from '../src/common/guards/permissions.guard';
import {
  IS_ADMIN_KEY,
  NO_PERMISSION_REQUIRED_KEY,
  PERMISSIONS_KEY,
} from '../src/common/decorators';
import { permissionSatisfied } from '../src/common/rbac/permission-aliases';
import {
  ADMIN_LIMITED_PERMISSIONS,
  PRODUCT_MANAGER_PERMISSIONS,
  REVIEWER_PERMISSIONS,
} from '../../../database/src/seeds/01-auth';

/**
 * Exercises `PermissionsGuard` — the thing that actually decides — against the
 * four shipped roles.
 *
 * The point is that this asks the guard, not a copy of the rules. Hiding a
 * sidebar link proves nothing; these cases are the direct-API attempts a hidden
 * link is supposed to make pointless, and they have to fail in the guard.
 */

const ROLE_PERMISSIONS: Record<string, string[]> = {
  super_admin: [], // resolved via isSuperAdmin, never by grant list
  admin: ADMIN_LIMITED_PERMISSIONS,
  product_manager: PRODUCT_MANAGER_PERMISSIONS,
  reviewer: REVIEWER_PERMISSIONS,
};

function guardFor(role: string, required: string[] | undefined, opts?: { adminRoute?: boolean }) {
  const reflector = {
    getAllAndOverride: (key: string) => {
      if (key === PERMISSIONS_KEY) return required;
      if (key === IS_ADMIN_KEY) return opts?.adminRoute ?? true;
      if (key === NO_PERMISSION_REQUIRED_KEY) return false;
      return undefined;
    },
  } as unknown as Reflector;

  const rbac = {
    isSuperAdmin: vi.fn(async () => role === 'super_admin'),
    adminHasPermissions: vi.fn(async (_id: string, req: string[], satisfies = permissionSatisfied) => {
      if (role === 'super_admin') return true;
      const owned = ROLE_PERMISSIONS[role] ?? [];
      return req.every((p) => satisfies(owned, p));
    }),
  };

  const ctx = {
    getHandler: () => function handler() {},
    getClass: () => class Controller {},
    switchToHttp: () => ({
      getRequest: () => ({ user: { sub: `admin-${role}`, type: 'admin', role } }),
    }),
  } as never;

  return { guard: new PermissionsGuard(reflector, rbac as never), ctx };
}

async function allows(role: string, required: string[]): Promise<boolean> {
  const { guard, ctx } = guardFor(role, required);
  try {
    return await guard.canActivate(ctx);
  } catch (err) {
    if (err instanceof ForbiddenException) return false;
    throw err;
  }
}

/**
 * The direct-URL / direct-API cases named in the RBAC requirements, expressed
 * as (role, the permission that route's controller declares).
 */
const MATRIX: Array<{ route: string; permission: string; allowed: string[] }> = [
  // Administrator management — super_admin alone.
  { route: 'GET /admin/rbac/admins', permission: 'admins:read', allowed: ['super_admin'] },
  { route: 'POST /admin/admins/invite', permission: 'admins:write', allowed: ['super_admin'] },
  { route: 'PATCH /admin/admins/:id/role', permission: 'admins:write', allowed: ['super_admin'] },
  { route: 'POST /admin/admins/:id/disable', permission: 'admins:write', allowed: ['super_admin'] },
  // RBAC itself.
  { route: 'GET /admin/rbac/roles', permission: 'rbac:read', allowed: ['super_admin'] },
  { route: 'POST /admin/rbac/role-permissions', permission: 'rbac:write', allowed: ['super_admin'] },
  // Keys, webhooks, flags, payment config — all settings:write / system:write.
  { route: 'POST /admin/settings (api keys)', permission: 'settings:write', allowed: ['super_admin'] },
  { route: 'POST /admin/feature-flags', permission: 'settings:write', allowed: ['super_admin'] },
  { route: 'payments configuration', permission: 'payments:write', allowed: ['super_admin'] },
  // Infrastructure and security configuration.
  { route: 'ops deployments (write)', permission: 'ops:write', allowed: ['super_admin'] },
  { route: 'security configuration', permission: 'security:write', allowed: ['super_admin'] },
  { route: 'security manage', permission: 'security:manage', allowed: ['super_admin'] },
  { route: 'system administration', permission: 'system:write', allowed: ['super_admin'] },

  // Business surfaces the roles are supposed to reach.
  {
    route: 'GET /admin/plm/products/search',
    permission: 'plm:read',
    allowed: ['super_admin', 'admin', 'product_manager', 'reviewer'],
  },
  {
    route: 'POST /admin/plm/products',
    permission: 'plm:write',
    allowed: ['super_admin', 'admin', 'product_manager'],
  },
  {
    route: 'CMS write',
    permission: 'cms:write',
    allowed: ['super_admin', 'admin', 'product_manager'],
  },
  {
    route: 'SEO write',
    permission: 'seo:write',
    allowed: ['super_admin', 'admin', 'product_manager'],
  },
  {
    route: 'marketing write',
    permission: 'marketing:write',
    allowed: ['super_admin', 'admin', 'product_manager'],
  },
  {
    route: 'GET /admin/customers',
    permission: 'customers:read',
    allowed: ['super_admin', 'admin', 'product_manager', 'reviewer'],
  },
  // Refunds move money: product_manager and reviewer are out.
  {
    route: 'order refund',
    permission: 'orders:refund',
    allowed: ['super_admin', 'admin'],
  },
];

const ALL_ROLES = ['super_admin', 'admin', 'product_manager', 'reviewer'];

describe('PermissionsGuard — four-role matrix', () => {
  for (const { route, permission, allowed } of MATRIX) {
    for (const role of ALL_ROLES) {
      const expected = allowed.includes(role);
      it(`${role} ${expected ? 'may' : 'may NOT'} ${route} (${permission})`, async () => {
        await expect(allows(role, [permission])).resolves.toBe(expected);
      });
    }
  }
});

describe('PermissionsGuard — fails closed', () => {
  it('denies an admin route that declares no permission', async () => {
    const { guard, ctx } = guardFor('admin', undefined);
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('denies a super admin an undeclared admin route too', async () => {
    // Forgetting a decorator must be visible, not silently permitted for the
    // one role that would never notice.
    const { guard, ctx } = guardFor('super_admin', undefined);
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('leaves non-admin routes to the customer guards', async () => {
    const { guard, ctx } = guardFor('admin', undefined, { adminRoute: false });
    await expect(guard.canActivate(ctx)).resolves.toBe(true);
  });

  it('rejects a caller whose token is not an admin token', async () => {
    const reflector = {
      getAllAndOverride: (key: string) => {
        if (key === PERMISSIONS_KEY) return ['plm:read'];
        if (key === IS_ADMIN_KEY) return true;
        return false;
      },
    } as unknown as Reflector;
    const rbac = { isSuperAdmin: vi.fn(), adminHasPermissions: vi.fn() };
    const guard = new PermissionsGuard(reflector, rbac as never);
    const ctx = {
      getHandler: () => function h() {},
      getClass: () => class C {},
      switchToHttp: () => ({ getRequest: () => ({ user: { sub: 'u1', type: 'customer' } }) }),
    } as never;
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(ForbiddenException);
    // Never even consulted the role — a customer token cannot reach admin RBAC.
    expect(rbac.isSuperAdmin).not.toHaveBeenCalled();
  });

  it('ignores the role claim on the token and asks the database', async () => {
    // A demoted super admin's old token still claims super_admin. The guard
    // must resolve authority from RbacService, not from the claim.
    const reflector = {
      getAllAndOverride: (key: string) => {
        if (key === PERMISSIONS_KEY) return ['admins:write'];
        if (key === IS_ADMIN_KEY) return true;
        return false;
      },
    } as unknown as Reflector;
    const rbac = {
      isSuperAdmin: vi.fn(async () => false), // database says: no longer super
      adminHasPermissions: vi.fn(async () => false),
    };
    const guard = new PermissionsGuard(reflector, rbac as never);
    const ctx = {
      getHandler: () => function h() {},
      getClass: () => class C {},
      switchToHttp: () => ({
        getRequest: () => ({ user: { sub: 'admin-1', type: 'admin', role: 'super_admin' } }),
      }),
    } as never;
    await expect(guard.canActivate(ctx)).rejects.toBeInstanceOf(ForbiddenException);
    expect(rbac.isSuperAdmin).toHaveBeenCalledWith('admin-1');
  });
});
