import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  IS_ADMIN_KEY,
  NO_PERMISSION_REQUIRED_KEY,
  PERMISSIONS_KEY,
} from '../decorators';
import { RbacService } from '../../modules/rbac/rbac.service';
import type { JwtPayload } from '../decorators/current-user.decorator';
import { permissionSatisfied } from '../rbac/permission-aliases';

/**
 * Authorizes admin requests against permissions resolved from the DATABASE.
 *
 * Two changes from the original implementation, both load-bearing:
 *
 * 1. **No role-name bypass from the token.** This used to `return true` when
 *    the JWT's `role` claim read `super_admin`, before any lookup. That claim
 *    is fixed at mint time, so a demoted super admin kept full access until
 *    their token expired, and "even a Super Admin cannot do X" was not
 *    expressible anywhere. Super-admin authority is now resolved from
 *    `RbacService`, which reads the current role from the database on every
 *    request (Redis-cached, invalidated on every role or permission change).
 *
 * 2. **Fails closed.** An admin route with no `@RequirePermissions` used to be
 *    reachable by any authenticated admin. It is now denied unless explicitly
 *    marked `@NoPermissionRequired()`, so forgetting a decorator produces a
 *    visible 403 during development instead of a silent hole in production.
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  private readonly logger = new Logger(PermissionsGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly rbac: RbacService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const isAdminRoute = this.reflector.getAllAndOverride<boolean>(IS_ADMIN_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const noPermissionRequired = this.reflector.getAllAndOverride<boolean>(
      NO_PERMISSION_REQUIRED_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!required?.length) {
      // Non-admin routes are governed by the customer guards, not this one.
      if (!isAdminRoute) return true;
      if (noPermissionRequired) return true;

      const handler = `${context.getClass().name}.${context.getHandler().name}`;
      this.logger.error(
        `Admin route ${handler} declares no permission. Add @RequirePermissions(...) or @NoPermissionRequired().`,
      );
      throw new ForbiddenException('This action is not available.');
    }

    const request = context.switchToHttp().getRequest<{ user?: JwtPayload }>();
    const user = request.user;
    if (!user || user.type !== 'admin') {
      throw new ForbiddenException('Admin access required');
    }

    // Resolved from the database, never from the token's `role` claim.
    if (await this.rbac.isSuperAdmin(user.sub)) return true;

    const hasAll = await this.rbac.adminHasPermissions(user.sub, required, permissionSatisfied);
    if (!hasAll) {
      throw new ForbiddenException('Insufficient permissions');
    }
    return true;
  }
}
