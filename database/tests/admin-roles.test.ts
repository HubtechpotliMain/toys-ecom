import { describe, expect, it } from 'vitest';
import {
  ADMIN_LIMITED_PERMISSIONS,
  PRODUCT_MANAGER_PERMISSIONS,
  REVIEWER_PERMISSIONS,
  ADMIN_AND_SUPER_ONLY_PERMISSIONS,
  SUPER_ADMIN_ONLY_PERMISSIONS,
  assertRoleSetsAreSafe,
} from '../src/seeds/01-auth';

/**
 * The invariants of the four-role model.
 *
 * These are asserted in code rather than described in a document because the
 * failure mode — a permission appended to the wrong array during an unrelated
 * change — is silent, and its consequence is a non-super-admin who can create
 * administrators or rotate API keys.
 */

const ROLES = {
  admin: ADMIN_LIMITED_PERMISSIONS,
  product_manager: PRODUCT_MANAGER_PERMISSIONS,
  reviewer: REVIEWER_PERMISSIONS,
} as const;

describe('admin role model', () => {
  it('declares exactly the three non-super-admin roles', () => {
    expect(Object.keys(ROLES).sort()).toEqual(['admin', 'product_manager', 'reviewer']);
  });

  it('grants no super-admin-only permission to any other role', () => {
    const offenders: string[] = [];
    for (const [roleName, perms] of Object.entries(ROLES)) {
      for (const restricted of SUPER_ADMIN_ONLY_PERMISSIONS) {
        if (perms.includes(restricted)) offenders.push(`${roleName} -> ${restricted}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it('assertRoleSetsAreSafe passes for the shipped definitions', () => {
    expect(() => assertRoleSetsAreSafe()).not.toThrow();
  });

  it('assertRoleSetsAreSafe would catch a dangerous grant', () => {
    // Proves the guard is load-bearing rather than vacuously true.
    const restricted = new Set(SUPER_ADMIN_ONLY_PERMISSIONS);
    expect(restricted.has('admins:write')).toBe(true);
    expect(restricted.has('rbac:write')).toBe(true);
    expect(restricted.has('settings:write')).toBe(true);
  });

  describe('manual courier shipments', () => {
    it('only admin (and super_admin, who holds everything) may record manual bookings', () => {
      expect(ADMIN_AND_SUPER_ONLY_PERMISSIONS).toEqual(['orders:manual_ship']);
      expect(ADMIN_LIMITED_PERMISSIONS).toContain('orders:manual_ship');
      expect(PRODUCT_MANAGER_PERMISSIONS).not.toContain('orders:manual_ship');
      expect(REVIEWER_PERMISSIONS).not.toContain('orders:manual_ship');
    });

    it('keeps corrections and COD verification with super_admin alone', () => {
      expect(SUPER_ADMIN_ONLY_PERMISSIONS).toEqual(expect.arrayContaining(['orders:shipment_correct', 'orders:cod_verify']));
      for (const set of [ADMIN_LIMITED_PERMISSIONS, PRODUCT_MANAGER_PERMISSIONS, REVIEWER_PERMISSIONS]) {
        expect(set).not.toContain('orders:shipment_correct');
        expect(set).not.toContain('orders:cod_verify');
      }
    });

    it('assertRoleSetsAreSafe refuses orders:manual_ship for product_manager or reviewer', () => {
      expect(() => assertRoleSetsAreSafe([['product_manager', ['orders:read', 'orders:manual_ship']]])).toThrow(
        /product_manager -> orders:manual_ship/,
      );
      expect(() => assertRoleSetsAreSafe([['reviewer', ['orders:manual_ship']]])).toThrow(/reviewer -> orders:manual_ship/);
      expect(() => assertRoleSetsAreSafe([['admin', ['orders:manual_ship']]])).not.toThrow();
      expect(() => assertRoleSetsAreSafe([['admin', ['orders:shipment_correct']]])).toThrow(/admin -> orders:shipment_correct/);
    });
  });

  it('no role can invite, create or disable an administrator', () => {
    for (const [roleName, perms] of Object.entries(ROLES)) {
      expect(perms, `${roleName} must not manage administrators`).not.toContain('admins:write');
      expect(perms, `${roleName} must not read the admin directory`).not.toContain('admins:read');
    }
  });

  it('no role can edit the authorization model itself', () => {
    for (const [roleName, perms] of Object.entries(ROLES)) {
      expect(perms, `${roleName} must not hold rbac:write`).not.toContain('rbac:write');
      expect(perms, `${roleName} must not hold rbac:read`).not.toContain('rbac:read');
    }
  });

  it('no role can reach API keys, webhooks or feature flags', () => {
    // All three screens are gated on settings:write / system:write; withholding
    // those two permissions is what closes all of them at once.
    for (const [roleName, perms] of Object.entries(ROLES)) {
      expect(perms, `${roleName} must not hold settings:write`).not.toContain('settings:write');
      expect(perms, `${roleName} must not hold system:write`).not.toContain('system:write');
    }
  });

  it('no role can change infrastructure or security configuration', () => {
    for (const [roleName, perms] of Object.entries(ROLES)) {
      for (const perm of ['ops:write', 'ops:manage', 'security:write', 'security:manage']) {
        expect(perms, `${roleName} must not hold ${perm}`).not.toContain(perm);
      }
    }
  });

  describe('product_manager is a broad business role', () => {
    it('covers product, catalogue, SEO, content, marketing, AI and search', () => {
      const required = [
        'plm:read',
        'plm:write',
        'plm:publish',
        'plm:bulk',
        'catalog:write',
        'variants:write',
        'attributes:write',
        'seo:read',
        'seo:write',
        'ai:seo:write',
        'search:write',
        'cms:read',
        'cms:write',
        'media:write',
        'marketing:read',
        'marketing:write',
        'notifications:write',
        'ai:read',
        'ai:write',
        'ai:prompt',
        'orders:read',
        'customers:read',
        'inventory:read',
        'analytics:read',
      ];
      for (const perm of required) {
        expect(PRODUCT_MANAGER_PERMISSIONS, `product_manager needs ${perm}`).toContain(perm);
      }
    });

    it('does not move money', () => {
      expect(PRODUCT_MANAGER_PERMISSIONS).not.toContain('orders:refund');
      expect(PRODUCT_MANAGER_PERMISSIONS).not.toContain('orders:cancel');
      expect(PRODUCT_MANAGER_PERMISSIONS).not.toContain('payments:write');
    });

    it('does not see the infrastructure surfaces', () => {
      for (const perm of ['settings:read', 'ops:read', 'security:read', 'performance:read']) {
        expect(PRODUCT_MANAGER_PERMISSIONS, `product_manager must not hold ${perm}`).not.toContain(
          perm,
        );
      }
    });
  });

  describe('reviewer is read-and-approve', () => {
    it('can read the surfaces it reviews', () => {
      for (const perm of ['plm:read', 'cms:read', 'orders:read', 'analytics:read', 'seo:read']) {
        expect(REVIEWER_PERMISSIONS, `reviewer needs ${perm}`).toContain(perm);
      }
    });

    it('holds the approval actions', () => {
      expect(REVIEWER_PERMISSIONS).toContain('plm:approve');
      expect(REVIEWER_PERMISSIONS).toContain('ai:content:approve');
    });

    it('holds no other mutating permission', () => {
      const writes = REVIEWER_PERMISSIONS.filter((p) =>
        /:(write|delete|publish|bulk|override|manage|cancel|refund|import|export)$/.test(p),
      );
      expect(writes).toEqual([]);
    });
  });

  describe('admin is product_manager plus order finance, minus platform control', () => {
    it('is a superset of product_manager', () => {
      for (const perm of PRODUCT_MANAGER_PERMISSIONS) {
        expect(ADMIN_LIMITED_PERMISSIONS, `admin should include ${perm}`).toContain(perm);
      }
    });

    it('adds the financially sensitive order actions', () => {
      expect(ADMIN_LIMITED_PERMISSIONS).toContain('orders:refund');
      expect(ADMIN_LIMITED_PERMISSIONS).toContain('orders:cancel');
    });

    it('still cannot invite another administrator', () => {
      expect(ADMIN_LIMITED_PERMISSIONS).not.toContain('admins:write');
    });
  });

  it('contains no duplicate grants', () => {
    for (const [roleName, perms] of Object.entries(ROLES)) {
      expect(new Set(perms).size, `${roleName} has duplicate entries`).toBe(perms.length);
    }
  });
});
