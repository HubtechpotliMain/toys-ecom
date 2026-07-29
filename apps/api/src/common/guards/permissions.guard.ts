import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PERMISSIONS_KEY } from '../decorators';
import { RbacService } from '../../modules/rbac/rbac.service';
import type { JwtPayload } from '../decorators/current-user.decorator';
import { permissionSatisfied } from '../rbac/permission-aliases';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly rbac: RbacService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<string[]>(PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required?.length) return true;

    const request = context.switchToHttp().getRequest<{ user?: JwtPayload }>();
    const user = request.user;
    if (!user || user.type !== 'admin') {
      throw new ForbiddenException('Admin access required');
    }

    // Super admins can access all admin routes.
    if (user.role === 'super_admin') return true;

    const hasAll = await this.rbac.adminHasPermissions(user.sub, required, permissionSatisfied);
    if (!hasAll) {
      throw new ForbiddenException('Insufficient permissions');
    }
    return true;
  }
}
