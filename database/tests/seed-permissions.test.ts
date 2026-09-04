import { describe, expect, it } from 'vitest';
import {
  ADMIN_PERMISSIONS,
  ADMIN_LIMITED_PERMISSIONS,
  PRODUCT_MANAGER_PERMISSIONS,
  REVIEWER_PERMISSIONS,
} from '../src/seeds/01-auth';

/**
 * The seed's role grants, checked against the seed's own permission catalog.
 *
 * A grant naming a slug that is not in ADMIN_PERMISSIONS is silently dropped:
 * the seed looks the name up, finds nothing, and inserts no row. The role then
 * comes out of seeding quietly missing a capability, and the only symptom is a
 * 403 on one page — which is how the `admin` role ended up unable to open
 * Products. A typo here has exactly the same shape.
 */

const declared = new Set(ADMIN_PERMISSIONS.map((p) => p.name));

describe('seeded role grants', () => {
  it.each([
    ['admin', ADMIN_LIMITED_PERMISSIONS],
    ['product_manager', PRODUCT_MANAGER_PERMISSIONS],
    ['reviewer', REVIEWER_PERMISSIONS],
  ])('%s only grants permissions the catalog declares', (_role, granted) => {
    expect(granted.filter((p) => !declared.has(p))).toEqual([]);
  });

  it('declares no permission twice', () => {
    const names = ADMIN_PERMISSIONS.map((p) => p.name);
    expect(names.length).toBe(new Set(names).size);
  });

  it('gives the operations admin read access to the Products screen', () => {
    // The Products page calls GET /admin/plm/products/search, which requires
    // `plm:read` — not the `catalog:read` this role was originally given, and
    // the two are not aliases.
    expect(ADMIN_LIMITED_PERMISSIONS).toContain('plm:read');
  });

  it('lets the general admin do product work', () => {
    // This assertion used to be its inverse: `admin` was held to read-only on
    // the catalogue. That was the deliberate decision at the time, and it has
    // been deliberately reversed — `admin` is now the broad business role, and
    // the boundary that matters is platform control (admins, RBAC, security,
    // infrastructure), not whether someone can edit a product. Those are held
    // super-admin-only and asserted in tests/admin-roles.test.ts.
    for (const write of [
      'plm:write',
      'plm:approve',
      'plm:publish',
      'plm:bulk',
      'plm:override',
      'catalog:write',
    ]) {
      expect(ADMIN_LIMITED_PERMISSIONS).toContain(write);
    }
  });

  it('files each permission under its own prefix, or a deliberate grouping', () => {
    // `module` is display metadata on the admin_permissions row; the matrix
    // groups by the slug prefix instead, so the two can differ. Where they do
    // it should be a decision, not a typo — fraud and compliance are filed
    // under security on purpose. Anything else has to be added here first.
    const INTENTIONAL_GROUPINGS: Record<string, string> = {
      fraud: 'security',
      compliance: 'security',
    };
    for (const p of ADMIN_PERMISSIONS) {
      const prefix = p.name.split(':')[0] as string;
      expect(p.module, `${p.name} declares module "${p.module}"`).toBe(
        INTENTIONAL_GROUPINGS[prefix] ?? prefix,
      );
    }
  });
});
