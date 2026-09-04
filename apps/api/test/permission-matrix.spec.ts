import { describe, expect, it, beforeEach } from 'vitest';
import { MetadataScanner } from '@nestjs/core';
import {
  AdminOnly,
  NoPermissionRequired,
  RequirePermissions,
} from '../src/common/decorators';
import { PermissionRegistryService } from '../src/modules/rbac/permission-registry.service';
import { PermissionMatrixService } from '../src/modules/rbac/permission-matrix.service';

/**
 * The permission matrix exists because an administrator could not open the
 * Products page and nothing in the system could say why.
 *
 * Three facts have to line up: the route's `@RequirePermissions`, a row in
 * `admin_permissions` making the slug grantable, and a grant to the caller's
 * role. Products failed on the third — the page calls
 * `GET /admin/plm/products/search`, which requires `plm:read`, while the
 * `admin` role was only ever seeded `catalog:read`, and the two are not
 * aliases. The 403 that produced named none of that.
 *
 * These tests pin the two properties that make the matrix trustworthy:
 * it reads the same metadata the guard reads (so it cannot quietly disagree
 * with enforcement), and it reports each of the three facts separately instead
 * of collapsing them into "denied".
 */

// Controllers declared with the real decorators. If the decorator contract
// changes, these fail — which is the point: the registry must track the guard.
@AdminOnly()
class ProductsController {
  @RequirePermissions('plm:read')
  search() {}

  @RequirePermissions('plm:write')
  create() {}
}

@AdminOnly()
@RequirePermissions('orders:read')
class OrdersController {
  /** Inherits the class-level requirement. */
  list() {}

  /** Handler metadata must win over the class's. */
  @RequirePermissions('orders:refund')
  refund() {}
}

@AdminOnly()
class UndeclaredController {
  reportSomething() {}
}

@AdminOnly()
class ExemptController {
  @NoPermissionRequired()
  ping() {}
}

class PublicController {
  /** Not an admin route: the customer guards own it, not this one. */
  browse() {}
}

function registryFor(...controllers: object[]) {
  const discovery = {
    getControllers: () => controllers.map((instance) => ({ instance })),
  } as never;
  const registry = new PermissionRegistryService(discovery, new MetadataScanner());
  registry.onModuleInit();
  return registry;
}

describe('PermissionRegistryService', () => {
  it('derives permissions from the decorators rather than a hardcoded list', () => {
    const registry = registryFor(new ProductsController(), new OrdersController());
    expect(registry.getPermissionNames().sort()).toEqual([
      'orders:read',
      'orders:refund',
      'plm:read',
      'plm:write',
    ]);
  });

  it('records which routes demand a permission, so a grant can be justified', () => {
    const registry = registryFor(new ProductsController());
    const plmRead = registry.getPermissions().find((p) => p.name === 'plm:read');
    expect(plmRead?.routes.map((r) => r.handler)).toEqual(['ProductsController.search']);
  });

  it('splits the slug into module and action for the matrix axes', () => {
    const registry = registryFor(new ProductsController());
    const plmRead = registry.getPermissions().find((p) => p.name === 'plm:read');
    expect(plmRead).toMatchObject({ module: 'plm', action: 'read' });
  });

  it('lets handler metadata override the class, exactly as the guard does', () => {
    const registry = registryFor(new OrdersController());
    const refund = registry.getPermissions().find((p) => p.name === 'orders:refund');
    expect(refund?.routes.map((r) => r.handler)).toEqual(['OrdersController.refund']);
    const read = registry.getPermissions().find((p) => p.name === 'orders:read');
    // The class requirement applies to `list` only; `refund` replaced it.
    expect(read?.routes.map((r) => r.handler)).toEqual(['OrdersController.list']);
  });

  it('flags an admin route that declares nothing', () => {
    // The guard denies these to everyone. Silent denial is indistinguishable
    // from a missing grant, so it has to be reported as its own condition.
    const registry = registryFor(new UndeclaredController());
    expect(registry.getUndeclaredRoutes()).toEqual([
      { handler: 'UndeclaredController.reportSomething' },
    ]);
  });

  it('does not flag a route that opted out explicitly', () => {
    const registry = registryFor(new ExemptController());
    expect(registry.getUndeclaredRoutes()).toEqual([]);
  });

  it('ignores non-admin routes', () => {
    const registry = registryFor(new PublicController());
    expect(registry.getPermissionNames()).toEqual([]);
    expect(registry.getUndeclaredRoutes()).toEqual([]);
  });
});

interface FakeDb {
  permissions: Array<{ id: string; name: string }>;
  roles: Array<{ id: string; name: string; description: string | null }>;
  grants: Array<{ roleId: string; permissionName: string }>;
  admins: Array<Record<string, unknown>>;
}

/**
 * Drizzle's builder is fluent and lazily awaited. Rather than mock its whole
 * surface, dispatch on the first table each query touches — enough to give the
 * matrix its four result sets, and it keeps the test about the matrix.
 */
function fakeDrizzle(data: FakeDb) {
  const result = (rows: unknown[]) => {
    const chain: Record<string, unknown> = {};
    for (const key of ['from', 'innerJoin', 'orderBy', 'where']) {
      chain[key] = () => chain;
    }
    chain.then = (resolve: (v: unknown) => unknown) => Promise.resolve(rows).then(resolve);
    return chain;
  };

  return {
    db: {
      select: (shape: Record<string, unknown>) => {
        const keys = Object.keys(shape);
        if (keys.includes('email')) return result(data.admins);
        if (keys.includes('permissionName')) return result(data.grants);
        if (keys.includes('description')) return result(data.roles);
        return result(data.permissions);
      },
    },
  } as never;
}

describe('PermissionMatrixService', () => {
  let data: FakeDb;

  beforeEach(() => {
    data = {
      // Every slug the fake controllers enforce, so a test that removes one
      // isolates that removal instead of counting a pre-existing gap.
      permissions: [
        { id: 'p1', name: 'plm:read' },
        { id: 'p2', name: 'plm:write' },
        { id: 'p3', name: 'orders:read' },
        { id: 'p4', name: 'orders:refund' },
        { id: 'p5', name: 'catalog:read' },
        // Grantable, enforced by nothing.
        { id: 'p6', name: 'legacy:cleanup' },
      ],
      roles: [
        { id: 'r1', name: 'admin', description: 'Operations admin' },
        { id: 'r2', name: 'super_admin', description: 'Founder' },
      ],
      grants: [{ roleId: 'r1', permissionName: 'catalog:read' }],
      admins: [
        {
          id: 'a1',
          email: 'ops@example.com',
          firstName: 'Ops',
          lastName: 'User',
          roleId: 'r1',
          roleName: 'admin',
          status: 'active',
          isActive: true,
        },
      ],
    };
  });

  const build = () => {
    const registry = registryFor(new ProductsController(), new OrdersController());
    return new PermissionMatrixService(fakeDrizzle(data), registry).build();
  };

  it('shows the exact gap that locked admins out of Products', async () => {
    const matrix = await build();
    const adminRole = matrix.roles.find((r) => r.name === 'admin');

    // The role has catalog:read and the route wants plm:read. Both facts are
    // visible, which is what the 403 never said.
    expect(adminRole?.granted).toEqual(['catalog:read']);
    expect(adminRole?.effective).not.toContain('plm:read');
    expect(matrix.permissions.find((p) => p.name === 'plm:read')?.routes).toContain(
      'ProductsController.search',
    );
  });

  it('marks a permission the code enforces but the database cannot grant', async () => {
    // The worst case: no row in admin_permissions, so the RBAC screen cannot
    // even offer the grant and no amount of role editing fixes the 403.
    data.permissions = data.permissions.filter((p) => p.name !== 'plm:read');
    const matrix = await build();

    expect(matrix.permissions.find((p) => p.name === 'plm:read')).toMatchObject({
      grantable: false,
      gap: 'missing_in_database',
    });
    expect(matrix.summary.missingInDatabase).toBe(1);
  });

  it('marks a grantable permission that no route enforces', async () => {
    const matrix = await build();
    expect(matrix.permissions.find((p) => p.name === 'legacy:cleanup')).toMatchObject({
      grantable: true,
      routes: [],
      gap: 'unused_by_code',
    });
  });

  it('resolves aliases the way the guard does', async () => {
    // A database still holding the legacy dot-form must read as satisfying the
    // colon-form the controllers require, or the matrix would report a lockout
    // that is not real.
    data.permissions.push({ id: 'p7', name: 'orders.read' });
    data.grants.push({ roleId: 'r1', permissionName: 'orders.read' });
    const matrix = await build();

    const adminRole = matrix.roles.find((r) => r.name === 'admin');
    expect(adminRole?.granted).toContain('orders.read');
    expect(adminRole?.effective).toContain('orders:read');
  });

  it('shows super admins with everything, since the guard never consults their grants', async () => {
    const matrix = await build();
    const superAdmin = matrix.roles.find((r) => r.name === 'super_admin');
    expect(superAdmin?.isSuperAdmin).toBe(true);
    expect(superAdmin?.granted).toEqual([]);
    expect(superAdmin?.effective.sort()).toEqual([
      'orders:read',
      'orders:refund',
      'plm:read',
      'plm:write',
    ]);
  });

  it('reports each administrator with the role and status that decide access', async () => {
    const matrix = await build();
    expect(matrix.admins).toEqual([
      {
        id: 'a1',
        email: 'ops@example.com',
        name: 'Ops User',
        roleId: 'r1',
        roleName: 'admin',
        status: 'active',
        isActive: true,
      },
    ]);
    expect(matrix.roles.find((r) => r.name === 'admin')?.adminCount).toBe(1);
  });
});
