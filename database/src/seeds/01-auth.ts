import { eq } from 'drizzle-orm';
import { hashSync } from 'bcryptjs';
import {
  adminPermissions,
  adminRolePermissions,
  adminRoles,
  adminUsers,
  permissions,
  rolePermissions,
  roles,
} from '../schema';
import type { SeedContext } from './types';

export const ADMIN_PERMISSIONS = [
  { name: 'catalog:read', module: 'catalog' },
  { name: 'catalog:write', module: 'catalog' },
  { name: 'inventory:read', module: 'inventory' },
  { name: 'inventory:write', module: 'inventory' },
  { name: 'warehouse:read', module: 'warehouse' },
  { name: 'warehouse:write', module: 'warehouse' },
  { name: 'wms:purchase:read', module: 'wms' },
  { name: 'wms:purchase:write', module: 'wms' },
  { name: 'wms:transfer:read', module: 'wms' },
  { name: 'wms:transfer:write', module: 'wms' },
  { name: 'wms:transfer:approve', module: 'wms' },
  { name: 'wms:import', module: 'wms' },
  { name: 'wms:export', module: 'wms' },
  { name: 'orders:read', module: 'orders' },
  { name: 'orders:write', module: 'orders' },
  { name: 'orders:update', module: 'orders' },
  { name: 'orders:cancel', module: 'orders' },
  { name: 'orders:refund', module: 'orders' },
  { name: 'orders:return', module: 'orders' },
  { name: 'orders:ship', module: 'orders' },
  { name: 'orders:invoice', module: 'orders' },
  { name: 'payments:write', module: 'payments' },
  { name: 'shipping:write', module: 'shipping' },
  { name: 'cms:read', module: 'cms' },
  { name: 'cms:write', module: 'cms' },
  { name: 'settings:read', module: 'settings' },
  { name: 'settings:write', module: 'settings' },
  { name: 'seo:read', module: 'seo' },
  { name: 'seo:write', module: 'seo' },
  { name: 'customers:read', module: 'customers' },
  { name: 'customers:write', module: 'customers' },
  { name: 'reviews:read', module: 'reviews' },
  { name: 'reviews:write', module: 'reviews' },
  { name: 'support:read', module: 'support' },
  { name: 'support:write', module: 'support' },
  { name: 'analytics:read', module: 'analytics' },
  { name: 'analytics:write', module: 'analytics' },
  { name: 'analytics:export', module: 'analytics' },
  { name: 'analytics:manage', module: 'analytics' },
  { name: 'audit:read', module: 'audit' },
  { name: 'media:write', module: 'media' },
  { name: 'notifications:write', module: 'notifications' },
  { name: 'search:read', module: 'search' },
  { name: 'search:write', module: 'search' },
  { name: 'marketing:read', module: 'marketing' },
  { name: 'marketing:write', module: 'marketing' },
  { name: 'cx:read', module: 'cx' },
  { name: 'cx:write', module: 'cx' },
  { name: 'performance:read', module: 'performance' },
  { name: 'performance:write', module: 'performance' },
  { name: 'security:read', module: 'security' },
  { name: 'security:write', module: 'security' },
  { name: 'security:manage', module: 'security' },
  { name: 'fraud:read', module: 'security' },
  { name: 'fraud:write', module: 'security' },
  { name: 'compliance:read', module: 'security' },
  { name: 'compliance:write', module: 'security' },
  { name: 'quality:read', module: 'quality' },
  { name: 'quality:write', module: 'quality' },
  { name: 'quality:manage', module: 'quality' },
  { name: 'ops:read', module: 'ops' },
  { name: 'ops:write', module: 'ops' },
  { name: 'ops:manage', module: 'ops' },
  { name: 'pricing:read', module: 'pricing' },
  { name: 'pricing:write', module: 'pricing' },
  { name: 'rbac:read', module: 'rbac' },
  { name: 'rbac:write', module: 'rbac' },
  { name: 'admins:read', module: 'admins' },
  { name: 'admins:write', module: 'admins' },
  { name: 'system:write', module: 'system' },
  { name: 'plm:read', module: 'plm' },
  { name: 'plm:write', module: 'plm' },
  { name: 'plm:approve', module: 'plm' },
  { name: 'plm:publish', module: 'plm' },
  { name: 'plm:bulk', module: 'plm' },
  { name: 'plm:override', module: 'plm' },
  { name: 'variants:read', module: 'variants' },
  { name: 'variants:write', module: 'variants' },
  { name: 'attributes:read', module: 'attributes' },
  { name: 'attributes:write', module: 'attributes' },
  { name: 'ai:seo:write', module: 'ai' },
  { name: 'ai:content:approve', module: 'ai' },
  { name: 'ai:read', module: 'ai' },
  { name: 'ai:write', module: 'ai' },
  { name: 'ai:prompt', module: 'ai' },
  { name: 'ai:provider', module: 'ai' },
  { name: 'ai:analytics', module: 'ai' },
  { name: 'ai:logs', module: 'ai' },
  { name: 'ai:cost', module: 'ai' },
  { name: 'media:read', module: 'media' },
];

export const PRODUCT_MANAGER_PERMISSIONS = [
  'plm:read',
  'plm:write',
  'plm:approve',
  'plm:publish',
  'plm:bulk',
  'plm:override',
  'variants:read',
  'variants:write',
  'attributes:read',
  'attributes:write',
  'ai:seo:write',
  'ai:content:approve',
  'ai:read',
  'ai:write',
  'ai:prompt',
  'ai:analytics',
  'media:read',
  'media:write',
  'catalog:read',
  'catalog:write',
  'inventory:read',
  'inventory:write',
  'warehouse:read',
  'warehouse:write',
  'pricing:read',
  'pricing:write',
  'marketing:read',
  'marketing:write',
  'seo:read',
  'seo:write',
  'analytics:read',
  'search:read',
  'orders:read',
];

export const REVIEWER_PERMISSIONS = ['plm:read', 'plm:approve', 'audit:read'];

/**
 * A general operations admin: reads everything it needs to work an order, and
 * writes only in the order lifecycle.
 *
 * `plm:read` is here because the Products screen is a PLM screen — it calls
 * `GET /admin/plm/products/search`, which requires `plm:read`, not the
 * `catalog:read` this list was written against. The two are not aliases (see
 * common/rbac/permission-aliases.ts), so an admin with `catalog:read` alone got
 * a 403 on the page every other grant in this list assumes they can see. The
 * grant is read-only: `plm:write`, `plm:approve`, `plm:publish`, `plm:bulk` and
 * `plm:override` stay with product_manager and reviewer.
 */
export const ADMIN_LIMITED_PERMISSIONS = [
  'catalog:read',
  'plm:read',
  'inventory:read',
  'orders:read',
  'orders:write',
  'orders:update',
  'orders:cancel',
  'orders:ship',
  'warehouse:read',
  'customers:read',
  'support:read',
  'analytics:read',
];

export async function seedAuth({ db }: SeedContext) {
  const [customerRole] = await db
    .insert(roles)
    .values({ name: 'customer', description: 'Default customer role' })
    .onConflictDoNothing()
    .returning();

  let superAdminRole = (
    await db
      .insert(adminRoles)
      .values({ name: 'super_admin', description: 'Full system access' })
      .onConflictDoNothing()
      .returning()
  )[0];

  if (!superAdminRole) {
    [superAdminRole] = await db
      .select()
      .from(adminRoles)
      .where(eq(adminRoles.name, 'super_admin'))
      .limit(1);
  }

  let adminRole = (
    await db
      .insert(adminRoles)
      .values({ name: 'admin', description: 'Limited admin access' })
      .onConflictDoNothing()
      .returning()
  )[0];

  if (!adminRole) {
    [adminRole] = await db
      .select()
      .from(adminRoles)
      .where(eq(adminRoles.name, 'admin'))
      .limit(1);
  }

  let productManagerRole = (
    await db
      .insert(adminRoles)
      .values({ name: 'product_manager', description: 'Product lifecycle management' })
      .onConflictDoNothing()
      .returning()
  )[0];

  if (!productManagerRole) {
    [productManagerRole] = await db
      .select()
      .from(adminRoles)
      .where(eq(adminRoles.name, 'product_manager'))
      .limit(1);
  }

  let reviewerRole = (
    await db
      .insert(adminRoles)
      .values({ name: 'reviewer', description: 'Product approval reviewer' })
      .onConflictDoNothing()
      .returning()
  )[0];

  if (!reviewerRole) {
    [reviewerRole] = await db
      .select()
      .from(adminRoles)
      .where(eq(adminRoles.name, 'reviewer'))
      .limit(1);
  }

  const permissionMap = new Map<string, string>();
  for (const perm of ADMIN_PERMISSIONS) {
    const [p] = await db
      .insert(adminPermissions)
      .values({ name: perm.name, description: perm.name, module: perm.module })
      .onConflictDoNothing()
      .returning();

    const record =
      p ??
      (
        await db
          .select()
          .from(adminPermissions)
          .where(eq(adminPermissions.name, perm.name))
          .limit(1)
      )[0];

    if (record) permissionMap.set(perm.name, record.id);
  }

  if (superAdminRole) {
    for (const perm of ADMIN_PERMISSIONS) {
      const permId = permissionMap.get(perm.name);
      if (permId) {
        await db
          .insert(adminRolePermissions)
          .values({ roleId: superAdminRole.id, permissionId: permId })
          .onConflictDoNothing();
      }
    }
  }

  if (adminRole) {
    for (const permName of ADMIN_LIMITED_PERMISSIONS) {
      const permId = permissionMap.get(permName);
      if (permId) {
        await db
          .insert(adminRolePermissions)
          .values({ roleId: adminRole.id, permissionId: permId })
          .onConflictDoNothing();
      }
    }
  }

  if (productManagerRole) {
    for (const permName of PRODUCT_MANAGER_PERMISSIONS) {
      const permId = permissionMap.get(permName);
      if (permId) {
        await db
          .insert(adminRolePermissions)
          .values({ roleId: productManagerRole.id, permissionId: permId })
          .onConflictDoNothing();
      }
    }
  }

  if (reviewerRole) {
    for (const permName of REVIEWER_PERMISSIONS) {
      const permId = permissionMap.get(permName);
      if (permId) {
        await db
          .insert(adminRolePermissions)
          .values({ roleId: reviewerRole.id, permissionId: permId })
          .onConflictDoNothing();
      }
    }
  }

  const customerPerms = [
    { name: 'profile:read', module: 'profile' },
    { name: 'profile:write', module: 'profile' },
    { name: 'orders:read', module: 'orders' },
  ];
  for (const perm of customerPerms) {
    const [p] = await db
      .insert(permissions)
      .values({ name: perm.name, description: perm.name, module: perm.module })
      .onConflictDoNothing()
      .returning();
    if (p && customerRole) {
      await db
        .insert(rolePermissions)
        .values({ roleId: customerRole.id, permissionId: p.id })
        .onConflictDoNothing();
    }
  }

  // Development convenience account ONLY.
  //
  // This previously used `onConflictDoUpdate` with a hard-coded password, so
  // every seed run reset the live super admin's credentials to a value
  // published in the repository. It is now:
  //   * refused outright in production — use `pnpm admin:bootstrap` instead;
  //   * insert-only, so an existing account's password is never overwritten;
  //   * overridable via SEED_ADMIN_EMAIL / SEED_ADMIN_PASSWORD.
  // The account still owes a mandatory 2FA enrolment at first login, exactly
  // like any other admin.
  if (process.env['NODE_ENV'] === 'production') {
    console.warn('[seed] Skipping dev super admin in production — run the admin bootstrap command.');
  } else if (superAdminRole) {
    const seedEmail = (process.env['SEED_ADMIN_EMAIL'] ?? 'admin@toyecom.com').toLowerCase();
    const seedPassword = process.env['SEED_ADMIN_PASSWORD'] ?? 'Admin@123456';
    await db
      .insert(adminUsers)
      .values({
        email: seedEmail,
        passwordHash: hashSync(seedPassword, 12),
        firstName: 'Super',
        lastName: 'Admin',
        roleId: superAdminRole.id,
        isActive: true,
        status: 'active',
        twoFactorStatus: 'required',
        passwordChangedAt: new Date(),
      })
      .onConflictDoNothing({ target: adminUsers.email });
  }

  return { customerRole, superAdminRole, adminRole, productManagerRole, reviewerRole };
}
