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
  { name: 'orders:manual_ship', module: 'orders' },
  { name: 'orders:shipment_correct', module: 'orders' },
  { name: 'orders:cod_verify', module: 'orders' },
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

/**
 * ─── Role permission sets ────────────────────────────────────────────────────
 *
 * Four roles, deliberately broad. This is a ~6-person startup: the cost of an
 * operator hitting "you don't have permission" on a page they need every day is
 * far higher than the cost of them being able to read a report they don't.
 *
 * The sets below build additively from a common read baseline, and the only
 * things withheld are capabilities that can compromise the platform or the
 * company. Those live in SUPER_ADMIN_ONLY_PERMISSIONS below and are enforced by
 * assertRoleSetsAreSafe(), so a later careless append to one of these arrays
 * fails the seed instead of quietly handing out admin management.
 */

/** Read access every administrator needs to do any job at all. */
const BASELINE_READ = [
  'analytics:read',
  'catalog:read',
  'plm:read',
  'variants:read',
  'attributes:read',
  'inventory:read',
  'warehouse:read',
  'orders:read',
  'customers:read',
  'reviews:read',
  'support:read',
  'media:read',
  'cms:read',
  'seo:read',
  'search:read',
  'marketing:read',
  'cx:read',
  'pricing:read',
  'ai:read',
  // Read-only audit visibility is explicitly allowed for every role; mutating
  // or deleting audit records is not a permission anyone holds.
  'audit:read',
];

/**
 * The broad product / content / growth role.
 *
 * There is no separate seo_admin, marketing_admin or content_admin: everyone
 * doing product upload, SEO, marketing, blogs, CMS or merchandising carries
 * this one role, so it owns write access across all of those surfaces.
 */
export const PRODUCT_MANAGER_PERMISSIONS = [
  ...BASELINE_READ,

  // Catalog & products — the core of the role.
  'catalog:write',
  'plm:write',
  'plm:approve',
  'plm:publish',
  'plm:bulk',
  'plm:override',
  'variants:write',
  'attributes:write',
  'pricing:write',

  // Inventory is part of the product workflow here, not a separate department.
  'inventory:write',
  'warehouse:write',

  // Orders: operational work, but not money movement. orders:refund and
  // orders:cancel are deliberately absent — they stay with admin/super_admin.
  'orders:write',
  'orders:update',
  'orders:ship',
  'orders:invoice',
  'orders:return',

  // SEO — the whole surface, since no seo_admin role exists.
  'seo:write',
  'search:write',

  // Content & CMS — pages, blogs, FAQ, banners, homepage, menus, widgets.
  'cms:write',
  'media:write',

  // Marketing — coupons, promotions, campaigns, email, referrals, A/B tests.
  'marketing:write',
  'notifications:write',
  'cx:write',

  // AI tooling used for product copy, SEO and merchandising.
  'ai:write',
  'ai:prompt',
  'ai:seo:write',
  'ai:content:approve',
  'ai:analytics',

  // Reporting on their own work.
  'analytics:write',
  'analytics:export',
];

/**
 * Read-and-approve. A reviewer signs work off; they do not author it.
 *
 * This was previously three permissions (plm:read, plm:approve, audit:read),
 * which meant a reviewer could not open the dashboard, see an order, or read
 * the CMS page they were being asked to approve.
 */
export const REVIEWER_PERMISSIONS = [
  ...BASELINE_READ,
  // The review actions themselves — the only writes this role gets.
  'plm:approve',
  'ai:content:approve',
];

/**
 * The general business administrator.
 *
 * Everything product_manager can do, plus the financially sensitive order
 * actions and customer/support writes. What it does NOT get is the
 * platform-compromising group: admin management, RBAC, security configuration,
 * infrastructure, API keys, webhooks and feature flags.
 *
 * Notably `admin` cannot invite or create another administrator — that is
 * admins:write, and it belongs to super_admin alone.
 */
export const ADMIN_LIMITED_PERMISSIONS = [
  ...PRODUCT_MANAGER_PERMISSIONS,

  // Order money movement and cancellation.
  'orders:cancel',
  // Recording hand-booked courier shipments (ADMIN_AND_SUPER_ONLY_PERMISSIONS).
  'orders:manual_ship',
  'orders:refund',
  'customers:write',
  'reviews:write',
  'support:write',
  'shipping:write',

  // Warehouse / WMS operations.
  'wms:purchase:read',
  'wms:purchase:write',
  'wms:transfer:read',
  'wms:transfer:write',
  'wms:transfer:approve',
  'wms:import',
  'wms:export',

  // Read-only visibility into platform health. The System sidebar group is
  // gated on these, so product_manager and reviewer do not see it at all —
  // their job is product, content and growth, not infrastructure.
  // Nothing here can change infrastructure: ops:write/manage, security:write,
  // settings:write and system:write are all super-admin-only.
  'settings:read',
  'ops:read',
  'security:read',
  'fraud:read',
  'compliance:read',
  'quality:read',
  'quality:write',
  'performance:read',
  'performance:write',
  'ai:logs',
  'ai:cost',
];

/**
 * Capabilities reserved for super_admin, listed explicitly so the intent is
 * auditable and so assertRoleSetsAreSafe() can prove no other role holds them.
 *
 * settings:write is here because it is the single permission behind API keys,
 * webhooks, feature flags and payment/tax configuration — removing one of those
 * screens without removing the permission would achieve nothing.
 */
export const SUPER_ADMIN_ONLY_PERMISSIONS = [
  'admins:read',
  'admins:write',
  'rbac:read',
  'rbac:write',
  'security:write',
  'security:manage',
  'system:write',
  'ops:write',
  'ops:manage',
  'settings:write',
  'payments:write',
  'analytics:manage',
  'quality:manage',
  'fraud:write',
  'compliance:write',
  'ai:provider',
  // Rewriting shipment history after the 10-minute undo window, and confirming
  // a COD order on the customer's behalf after a verification call.
  'orders:shipment_correct',
  'orders:cod_verify',
];

/**
 * Held by admin and super_admin, and by no other role. Recording a manual
 * courier booking moves the order to the customer's door; product_manager and
 * reviewer must never hold it, whatever is appended to their lists later.
 */
export const ADMIN_AND_SUPER_ONLY_PERMISSIONS = ['orders:manual_ship'];

/**
 * Fails the seed rather than silently granting a dangerous permission, if
 * someone later appends to one of the lists above without thinking.
 */
export function assertRoleSetsAreSafe(
  roleSets: Array<[string, string[]]> = [
    ['admin', ADMIN_LIMITED_PERMISSIONS],
    ['product_manager', PRODUCT_MANAGER_PERMISSIONS],
    ['reviewer', REVIEWER_PERMISSIONS],
  ],
): void {
  const restricted = new Set(SUPER_ADMIN_ONLY_PERMISSIONS);
  const adminOnly = new Set(ADMIN_AND_SUPER_ONLY_PERMISSIONS);
  const offenders: string[] = [];
  for (const [role, perms] of roleSets) {
    for (const perm of perms) {
      if (restricted.has(perm)) offenders.push(role + ' -> ' + perm);
      else if (adminOnly.has(perm) && role !== 'admin') offenders.push(role + ' -> ' + perm);
    }
  }
  if (offenders.length) {
    throw new Error(
      'Role definitions grant super-admin-only permissions: ' + offenders.join(', '),
    );
  }
}

export async function seedAuth({ db }: SeedContext) {
  // Refuse to seed a role model that hands a privileged capability to a
  // non-super-admin role, rather than discovering it in production.
  assertRoleSetsAreSafe();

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
