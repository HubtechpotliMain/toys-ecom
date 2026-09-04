import { describe, expect, it } from 'vitest';
import {
  navigation,
  canAccessNavItem,
  findNavMatch,
  flattenNavigation,
} from '../navigation';
import {
  ADMIN_LIMITED_PERMISSIONS,
  PRODUCT_MANAGER_PERMISSIONS,
  REVIEWER_PERMISSIONS,
} from '../../../../database/src/seeds/01-auth';

/**
 * What each role can see in the shell, derived from the shipped role grants.
 *
 * The sidebar and `PermissionGate` both answer from `canAccessNavItem` +
 * `findNavMatch`, so asserting those two here covers both: a link that is
 * hidden is also a route the gate refuses, and a link that is shown is a route
 * the gate lets through. That symmetry is the property worth testing — a
 * mismatch is what produces either a dead menu entry or a page nobody can
 * reach from the UI.
 *
 * This is presentation only. Every route's data is independently gated by
 * PermissionsGuard on the API (see apps/api/test/rbac-role-matrix.spec.ts).
 */

const ROLE_PERMISSIONS: Record<string, string[]> = {
  super_admin: [],
  admin: ADMIN_LIMITED_PERMISSIONS,
  product_manager: PRODUCT_MANAGER_PERMISSIONS,
  reviewer: REVIEWER_PERMISSIONS,
};

function visibleHrefs(role: string): Set<string> {
  const perms = ROLE_PERMISSIONS[role] ?? [];
  const out = new Set<string>();
  for (const group of navigation) {
    for (const item of group.items) {
      if (canAccessNavItem(item, perms, role)) out.add(item.href);
    }
  }
  return out;
}

/** What PermissionGate decides for a pasted URL. */
function gateAllows(role: string, pathname: string): boolean {
  const match = findNavMatch(pathname);
  const required = match?.item.permission;
  if (!required) return true;
  if (role === 'super_admin') return true;
  return (ROLE_PERMISSIONS[role] ?? []).includes(required);
}

/** Routes no role but super_admin may reach. */
const SUPER_ADMIN_ONLY_ROUTES = [
  '/admins',
  '/roles',
  '/settings/api-keys',
  '/settings/webhooks',
  '/settings/payments',
  '/settings/tax',
  '/settings/feature-flags',
];

const NON_SUPER_ROLES = ['admin', 'product_manager', 'reviewer'];

describe('permission-aware navigation', () => {
  it('every nav item except Dashboard and Profile declares a permission', () => {
    const open = navigation
      .flatMap((g) => g.items)
      .filter((i) => !i.permission)
      .map((i) => i.href)
      .sort();
    expect(open).toEqual(['/dashboard', '/settings/profile']);
  });

  it('super_admin sees every registered page', () => {
    const total = navigation.reduce((n, g) => n + g.items.length, 0);
    expect(visibleHrefs('super_admin').size).toBe(total);
  });

  for (const route of SUPER_ADMIN_ONLY_ROUTES) {
    for (const role of NON_SUPER_ROLES) {
      it(`${role} cannot see or open ${route}`, () => {
        expect(visibleHrefs(role).has(route), `${route} visible in sidebar`).toBe(false);
        expect(gateAllows(role, route), `${route} allowed by PermissionGate`).toBe(false);
      });
    }
    it(`super_admin can open ${route}`, () => {
      expect(gateAllows('super_admin', route)).toBe(true);
    });
  }

  describe('product_manager', () => {
    const shown = [
      '/products',
      '/product-dashboard',
      '/catalog',
      '/categories',
      '/brands',
      '/collections',
      '/orders',
      '/customers',
      '/inventory',
      '/marketing',
      '/marketing/coupons',
      '/marketing/campaigns',
      '/seo',
      '/cms/pages',
      '/blogs',
      '/banners',
      '/homepage',
      '/media',
      '/ai',
      '/bulk-ai-seo',
      '/analytics',
      '/audit-logs',
    ];
    for (const href of shown) {
      it(`sees ${href}`, () => {
        expect(visibleHrefs('product_manager').has(href)).toBe(true);
      });
    }

    const hidden = [
      '/admins',
      '/roles',
      '/settings',
      '/settings/api-keys',
      '/settings/webhooks',
      '/settings/payments',
      '/settings/security',
      '/ops/deployments',
      '/security',
      '/performance',
    ];
    for (const href of hidden) {
      it(`does not see ${href}`, () => {
        expect(visibleHrefs('product_manager').has(href)).toBe(false);
      });
    }

    it('sees only Audit Logs and Profile under Settings', () => {
      const settings = navigation.find((g) => g.id === 'settings');
      expect(settings).toBeDefined();
      const visible = settings!.items
        .filter((i) => canAccessNavItem(i, PRODUCT_MANAGER_PERMISSIONS, 'product_manager'))
        .map((i) => i.href)
        .sort();
      expect(visible).toEqual(['/audit-logs', '/settings/profile']);
    });
  });

  describe('reviewer', () => {
    it('sees the surfaces it reviews', () => {
      const v = visibleHrefs('reviewer');
      for (const href of ['/products', '/orders', '/cms/pages', '/analytics', '/seo']) {
        expect(v.has(href), `reviewer should see ${href}`).toBe(true);
      }
    });

    it('does not see write-only tools', () => {
      const v = visibleHrefs('reviewer');
      for (const href of ['/publishing', '/import-products', '/bulk-operations', '/admins']) {
        expect(v.has(href), `reviewer should not see ${href}`).toBe(false);
      }
    });

    it('can still open the approval queue it exists for', () => {
      expect(visibleHrefs('reviewer').has('/approval-queue')).toBe(true);
      expect(gateAllows('reviewer', '/approval-queue')).toBe(true);
    });
  });

  describe('admin', () => {
    it('sees everything product_manager sees', () => {
      const pm = visibleHrefs('product_manager');
      const ad = visibleHrefs('admin');
      for (const href of pm) {
        expect(ad.has(href), `admin should also see ${href}`).toBe(true);
      }
    });

    it('cannot reach administrator management', () => {
      expect(visibleHrefs('admin').has('/admins')).toBe(false);
      expect(gateAllows('admin', '/admins')).toBe(false);
    });

    it('cannot reach RBAC', () => {
      expect(visibleHrefs('admin').has('/roles')).toBe(false);
      expect(gateAllows('admin', '/roles')).toBe(false);
    });
  });

  describe('detail routes inherit their parent page permission', () => {
    it('a product detail URL resolves to the Products entry', () => {
      const match = findNavMatch('/products/abc-123');
      expect(match?.item.href).toBe('/products');
      expect(match?.item.permission).toBe('plm:read');
    });

    it('an unauthorized role is refused a detail URL, not just the list', () => {
      // reviewer holds plm:read, so this one is allowed; api-keys has no detail
      // route, so use RBAC, which reviewer lacks entirely.
      expect(gateAllows('reviewer', '/roles/some-role-id')).toBe(false);
    });
  });

  describe('command palette only offers permitted routes', () => {
    it('omits admin management for product_manager', () => {
      const items = flattenNavigation(PRODUCT_MANAGER_PERMISSIONS, 'product_manager');
      const hrefs = items.map((i) => i.href);
      expect(hrefs.includes('/admins')).toBe(false);
      expect(hrefs.includes('/roles')).toBe(false);
      expect(hrefs.includes('/products')).toBe(true);
    });

    it('offers everything to super_admin', () => {
      const total = navigation.reduce((n, g) => n + g.items.length, 0);
      expect(flattenNavigation([], 'super_admin').length).toBe(total);
    });
  });
});
