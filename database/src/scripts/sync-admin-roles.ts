/**
 * Reconciles the four admin roles in a live database with the permission sets
 * declared in `src/seeds/01-auth.ts`.
 *
 * The seed cannot do this job. It grants with `onConflictDoNothing`, so it only
 * ever adds: a role that was previously granted `settings:write` keeps it
 * forever, no matter what the code says. Tightening a role therefore needs an
 * explicit reconcile that also *revokes*.
 *
 * Safety properties:
 *   - Dry run by default. Nothing is written unless `--apply` is passed.
 *   - Roles and admin accounts are never created, renamed or deleted here.
 *     Only rows in `admin_role_permissions` change.
 *   - super_admin is never touched: `RbacService` treats it as holding every
 *     permission regardless of grant rows, so editing them would be noise.
 *   - Every affected administrator's Redis permission cache must be dropped
 *     afterwards. This script does NOT connect to Redis; it prints the exact
 *     keys and you clear them yourself. Until they are cleared, a live session
 *     keeps the old permission list for the remainder of the cache TTL.
 *
 * Usage:
 *   pnpm --filter @repo/database exec tsx src/scripts/sync-admin-roles.ts
 *   pnpm --filter @repo/database exec tsx src/scripts/sync-admin-roles.ts --apply
 */
import { and, eq, inArray } from 'drizzle-orm';
import { createDatabase } from '../index';
import { getDatabaseUrl } from '../load-env';
import {
  adminPermissions,
  adminRolePermissions,
  adminRoles,
  adminUsers,
} from '../schema';
import {
  ADMIN_LIMITED_PERMISSIONS,
  PRODUCT_MANAGER_PERMISSIONS,
  REVIEWER_PERMISSIONS,
  SUPER_ADMIN_ONLY_PERMISSIONS,
  assertRoleSetsAreSafe,
} from '../seeds/01-auth';

/** The only roles this project supports. Anything else is reported, not changed. */
const MANAGED_ROLES: Record<string, string[]> = {
  admin: ADMIN_LIMITED_PERMISSIONS,
  product_manager: PRODUCT_MANAGER_PERMISSIONS,
  reviewer: REVIEWER_PERMISSIONS,
};

const APPLY = process.argv.includes('--apply');

function unique(values: string[]): string[] {
  return [...new Set(values)].sort();
}

async function run() {
  assertRoleSetsAreSafe();

  const { db, client } = createDatabase(getDatabaseUrl());

  console.log(APPLY ? '=== APPLYING role permission sync ===' : '=== DRY RUN (pass --apply to write) ===');
  console.log('');

  const allPermissions = await db
    .select({ id: adminPermissions.id, name: adminPermissions.name })
    .from(adminPermissions);
  const permissionIdByName = new Map(allPermissions.map((p) => [p.name, p.id]));

  const roles = await db
    .select({ id: adminRoles.id, name: adminRoles.name })
    .from(adminRoles);

  // ── Current state ──────────────────────────────────────────────────────────
  const admins = await db
    .select({
      id: adminUsers.id,
      email: adminUsers.email,
      isActive: adminUsers.isActive,
      status: adminUsers.status,
      roleName: adminRoles.name,
    })
    .from(adminUsers)
    .innerJoin(adminRoles, eq(adminUsers.roleId, adminRoles.id));

  console.log(`Administrators (${admins.length}):`);
  for (const a of admins) {
    console.log(
      `  ${a.email.padEnd(36)} role=${(a.roleName ?? '?').padEnd(16)} active=${a.isActive} status=${a.status}`,
    );
  }
  console.log('');

  const unmanaged = roles.filter(
    (r) => r.name !== 'super_admin' && !(r.name in MANAGED_ROLES),
  );
  if (unmanaged.length) {
    console.log('Roles present but NOT in the four-role model (left untouched — review manually):');
    for (const r of unmanaged) {
      const holders = admins.filter((a) => a.roleName === r.name).length;
      console.log(`  ${r.name} (${holders} administrator(s))`);
    }
    console.log('');
  }

  const missingPermissionRows = unique(
    [...Object.values(MANAGED_ROLES).flat(), ...SUPER_ADMIN_ONLY_PERMISSIONS].filter(
      (name) => !permissionIdByName.has(name),
    ),
  );
  if (missingPermissionRows.length) {
    console.log(
      'Permissions referenced by the role model but absent from admin_permissions.\n' +
        'Run the seed first so these rows exist, otherwise the grants below are skipped:',
    );
    for (const name of missingPermissionRows) console.log(`  ${name}`);
    console.log('');
  }

  // ── Reconcile each managed role ────────────────────────────────────────────
  let totalGrants = 0;
  let totalRevokes = 0;
  const affectedAdminIds = new Set<string>();

  for (const [roleName, desiredList] of Object.entries(MANAGED_ROLES)) {
    const role = roles.find((r) => r.name === roleName);
    if (!role) {
      console.log(`Role "${roleName}" does not exist in this database — skipped. Run the seed to create it.`);
      continue;
    }

    const desired = new Set(unique(desiredList).filter((n) => permissionIdByName.has(n)));

    const currentRows = await db
      .select({ name: adminPermissions.name, permissionId: adminPermissions.id })
      .from(adminRolePermissions)
      .innerJoin(adminPermissions, eq(adminRolePermissions.permissionId, adminPermissions.id))
      .where(eq(adminRolePermissions.roleId, role.id));
    const current = new Set(currentRows.map((r) => r.name));

    const toGrant = [...desired].filter((n) => !current.has(n)).sort();
    const toRevoke = [...current].filter((n) => !desired.has(n)).sort();

    console.log(`── ${roleName} ──`);
    console.log(`   currently: ${current.size} permission(s) → target: ${desired.size}`);
    if (toGrant.length) console.log(`   + grant  (${toGrant.length}): ${toGrant.join(', ')}`);
    if (toRevoke.length) console.log(`   - revoke (${toRevoke.length}): ${toRevoke.join(', ')}`);
    if (!toGrant.length && !toRevoke.length) console.log('   already in sync');
    console.log('');

    totalGrants += toGrant.length;
    totalRevokes += toRevoke.length;

    if (toGrant.length || toRevoke.length) {
      const holders = admins.filter((a) => a.roleName === roleName);
      holders.forEach((h) => affectedAdminIds.add(h.id));
    }

    if (!APPLY) continue;

    if (toGrant.length) {
      const values = toGrant
        .map((name) => permissionIdByName.get(name))
        .filter((id): id is string => Boolean(id))
        .map((permissionId) => ({ roleId: role.id, permissionId }));
      if (values.length) {
        await db.insert(adminRolePermissions).values(values).onConflictDoNothing();
      }
    }

    if (toRevoke.length) {
      const ids = toRevoke
        .map((name) => permissionIdByName.get(name))
        .filter((id): id is string => Boolean(id));
      if (ids.length) {
        await db
          .delete(adminRolePermissions)
          .where(
            and(
              eq(adminRolePermissions.roleId, role.id),
              inArray(adminRolePermissions.permissionId, ids),
            ),
          );
      }
    }
  }

  // ── Cache invalidation ─────────────────────────────────────────────────────
  console.log('── Summary ──');
  console.log(`   grants:  ${totalGrants}`);
  console.log(`   revokes: ${totalRevokes}`);
  console.log(`   administrators whose effective permissions change: ${affectedAdminIds.size}`);
  console.log('');

  if (affectedAdminIds.size) {
    console.log('Redis keys that MUST be dropped so live sessions see the new grants:');
    for (const id of affectedAdminIds) {
      console.log(`  admin:permissions:${id}`);
      console.log(`  admin:is_super:${id}`);
    }
    console.log('');
    console.log(
      APPLY
        ? 'Clear them with: redis-cli DEL <keys above>  (or wait for the cache TTL).'
        : '',
    );
  }

  if (!APPLY) {
    console.log('DRY RUN — nothing was written. Re-run with --apply to commit.');
  } else {
    console.log('Applied.');
  }

  await client.end();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
