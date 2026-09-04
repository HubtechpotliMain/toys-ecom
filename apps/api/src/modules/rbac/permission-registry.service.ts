import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { DiscoveryService as NestDiscoveryService, MetadataScanner } from '@nestjs/core';
import {
  IS_ADMIN_KEY,
  NO_PERMISSION_REQUIRED_KEY,
  PERMISSIONS_KEY,
} from '../../common/decorators';

/**
 * What permissions actually exist, derived from the code that enforces them.
 *
 * Every other list in this repo is a copy: the seed's ADMIN_PERMISSIONS, the
 * security module's display catalog, the admin app's navigation table. Copies
 * drift, and the drift is invisible until an administrator is locked out of a
 * page — which is exactly what happened with the Products page, where the
 * route requires `plm:read` while the `admin` role was only ever granted
 * `catalog:read`.
 *
 * The authoritative source is the set of `@RequirePermissions(...)` decorators
 * the PermissionsGuard reads at request time. This service reads the same
 * metadata off the same handlers at boot, so it cannot disagree with the guard.
 * Nothing here is hardcoded; adding a decorated route adds a permission.
 */

export interface PermissionRoute {
  /** `ClassName.handlerName` — enough to find it without leaking the URL space. */
  handler: string;
  /** Every slug the route demands. The guard requires all of them (AND). */
  requires: string[];
}

export interface RegisteredPermission {
  name: string;
  /** Leading segment of the slug: `plm:read` → `plm`. Groups the matrix. */
  module: string;
  /** Trailing segment: `plm:read` → `read`. Columns of the matrix. */
  action: string;
  /** Routes that demand this permission, so a grant can be justified. */
  routes: PermissionRoute[];
}

/** An admin route that declares nothing. The guard denies these; so do we. */
export interface UndeclaredRoute {
  handler: string;
}

@Injectable()
export class PermissionRegistryService implements OnModuleInit {
  private readonly logger = new Logger(PermissionRegistryService.name);
  private permissions: RegisteredPermission[] = [];
  private undeclared: UndeclaredRoute[] = [];

  constructor(
    private readonly discovery: NestDiscoveryService,
    private readonly scanner: MetadataScanner,
  ) {}

  onModuleInit() {
    this.scan();
    this.logger.log(
      `Permission registry: ${this.permissions.length} permissions enforced across ` +
        `${this.permissions.reduce((n, p) => n + p.routes.length, 0)} admin route(s).`,
    );
    if (this.undeclared.length) {
      // The guard already fails these closed at request time; saying so at boot
      // turns a 403 someone has to reproduce into a line in the deploy log.
      this.logger.warn(
        `${this.undeclared.length} admin route(s) declare no permission and will be denied: ` +
          this.undeclared.map((r) => r.handler).join(', '),
      );
    }
  }

  /** Every permission the code enforces, module-then-name ordered. */
  getPermissions(): RegisteredPermission[] {
    return this.permissions;
  }

  /** Just the slugs — what a database's `admin_permissions` table should hold. */
  getPermissionNames(): string[] {
    return this.permissions.map((p) => p.name);
  }

  getUndeclaredRoutes(): UndeclaredRoute[] {
    return this.undeclared;
  }

  private scan() {
    const byName = new Map<string, RegisteredPermission>();
    const undeclared: UndeclaredRoute[] = [];

    for (const wrapper of this.discovery.getControllers()) {
      const { instance } = wrapper;
      if (!instance) continue;
      const ctor = Object.getPrototypeOf(instance)?.constructor;
      if (!ctor) continue;

      const classAdmin = Reflect.getMetadata(IS_ADMIN_KEY, ctor) === true;
      const classPermissions = Reflect.getMetadata(PERMISSIONS_KEY, ctor) as
        | string[]
        | undefined;
      const classExempt = Reflect.getMetadata(NO_PERMISSION_REQUIRED_KEY, ctor) === true;

      for (const methodName of this.scanner.getAllMethodNames(
        Object.getPrototypeOf(instance),
      )) {
        const handlerFn = (instance as Record<string, unknown>)[methodName];
        if (typeof handlerFn !== 'function') continue;

        // Same precedence the guard uses: handler metadata overrides class.
        const isAdmin = Reflect.getMetadata(IS_ADMIN_KEY, handlerFn) ?? classAdmin;
        if (!isAdmin) continue;

        const required =
          (Reflect.getMetadata(PERMISSIONS_KEY, handlerFn) as string[] | undefined) ??
          classPermissions;
        const handler = `${ctor.name}.${methodName}`;

        if (!required?.length) {
          const exempt =
            (Reflect.getMetadata(NO_PERMISSION_REQUIRED_KEY, handlerFn) as
              | boolean
              | undefined) ?? classExempt;
          if (!exempt) undeclared.push({ handler });
          continue;
        }

        for (const name of required) {
          const entry = byName.get(name) ?? {
            name,
            module: name.split(':')[0] ?? name,
            action: name.split(':').slice(1).join(':') || 'access',
            routes: [],
          };
          entry.routes.push({ handler, requires: required });
          byName.set(name, entry);
        }
      }
    }

    this.permissions = [...byName.values()].sort(
      (a, b) => a.module.localeCompare(b.module) || a.name.localeCompare(b.name),
    );
    this.undeclared = undeclared.sort((a, b) => a.handler.localeCompare(b.handler));
  }
}
