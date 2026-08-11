import { Injectable, UnauthorizedException, ExecutionContext } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { Reflector } from '@nestjs/core';
import { IS_ADMIN_KEY, IS_OPTIONAL_AUTH_KEY, IS_PUBLIC_KEY } from '../decorators';

@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {
  constructor(private reflector: Reflector) {
    super();
  }

  override canActivate(context: ExecutionContext) {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const isOptionalAuth = this.reflector.getAllAndOverride<boolean>(IS_OPTIONAL_AUTH_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const isAdmin = this.reflector.getAllAndOverride<boolean>(IS_ADMIN_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    // Admin routes are handled exclusively by AdminAuthGuard.
    // Returning false here prevents double-validation and eliminates the risk
    // of a misconfigured route (e.g. @AdminOnly() + @Public()) slipping through
    // this guard with no token checked.
    if (isAdmin) return false;
    if (isPublic && !isOptionalAuth) return true;
    if (isOptionalAuth) {
      return super.canActivate(context);
    }

    return super.canActivate(context);
  }

  override handleRequest<T>(err: Error | null, user: T, _info: unknown, context: ExecutionContext): T {
    const isOptionalAuth = this.reflector.getAllAndOverride<boolean>(IS_OPTIONAL_AUTH_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isOptionalAuth) {
      return user;
    }
    if (err || !user) {
      throw err ?? new UnauthorizedException('Authentication required');
    }
    return user;
  }
}
