import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { adminPermissions, createDatabase } from '@repo/database';
import { DRIZZLE } from '../../common/constants';
import { AppConfigService } from '../../config/config.service';
import { PermissionRegistryService } from './permission-registry.service';

/**
 * Makes every permission the code enforces grantable through the RBAC UI.
 *
 * `admin_permissions` is a catalog of slugs that *may* be assigned; it confers
 * nothing on its own. When a slug is enforced by a route but missing from that
 * catalog, the RBAC screen cannot offer it, so nobody can grant it and every
 * non-super-admin is locked out of the route permanently — with a plain 403 and
 * no indication that the fix is a missing catalog row rather than a policy
 * decision. That is reachable in any database seeded before a permission was
 * introduced, or bootstrapped without running the seed at all.
 *
 * This inserts the missing definitions and nothing else. It never creates a
 * role, never writes `admin_role_permissions`, and never widens anyone's
 * access: who gets a permission stays a human decision made through the
 * audited, step-up-protected RBAC endpoints. Adding a row can only ever make a
 * grant *possible*, never automatic.
 *
 * Set `RBAC_SYNC_PERMISSIONS=false` to disable it and manage the catalog by
 * hand instead.
 */
@Injectable()
export class PermissionSyncService implements OnModuleInit {
  private readonly logger = new Logger(PermissionSyncService.name);

  constructor(
    @Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>,
    private readonly registry: PermissionRegistryService,
    private readonly config: AppConfigService,
  ) {}

  async onModuleInit() {
    if (!this.config.rbacSyncPermissions) {
      this.logger.log('Permission catalog sync disabled (RBAC_SYNC_PERMISSIONS=false).');
      return;
    }
    try {
      const added = await this.sync();
      if (added.length) {
        this.logger.warn(
          `Registered ${added.length} permission(s) that routes enforce but the database ` +
            `could not grant: ${added.join(', ')}. They are now assignable in Admins → Permissions; ` +
            `no role was changed.`,
        );
      }
    } catch (err) {
      // A boot-time catalog sync must never keep the API down. The matrix
      // endpoint reports the same gap, so the information is not lost.
      this.logger.error(
        `Permission catalog sync failed: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  /** Returns the slugs it added. Idempotent; safe to run from every replica. */
  async sync(): Promise<string[]> {
    const enforced = this.registry.getPermissions();
    if (!enforced.length) return [];

    const existing = await this.drizzle.db
      .select({ name: adminPermissions.name })
      .from(adminPermissions);
    const have = new Set(existing.map((r) => r.name));

    const missing = enforced.filter((p) => !have.has(p.name));
    if (!missing.length) return [];

    await this.drizzle.db
      .insert(adminPermissions)
      .values(
        missing.map((p) => ({
          name: p.name,
          module: p.module,
          description: `Required by ${p.routes.length} route(s); registered automatically from code.`,
        })),
      )
      // Two replicas booting together race here; the unique index on `name`
      // decides and the loser skips.
      .onConflictDoNothing({ target: adminPermissions.name });

    return missing.map((p) => p.name);
  }
}
