import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { CUSTOMER_PERMISSIONS_KEY } from '../decorators';
import { RbacService } from '../../modules/rbac/rbac.service';
import type { JwtPayload } from '../decorators/current-user.decorator';

@Injectable()
export class CustomerPermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly rbac: RbacService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<string[]>(CUSTOMER_PERMISSIONS_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required?.length) return true;

    const request = context.switchToHttp().getRequest<{ user?: JwtPayload }>();
    const user = request.user;
    if (!user || user.type !== 'user') {
      throw new ForbiddenException('Authentication required');
    }

    const hasAll = await this.rbac.userHasPermissions(user.sub, required);
    if (!hasAll) throw new ForbiddenException('Insufficient permissions');
    return true;
  }
}
