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
    // Must return true (pass-through) so NestJS proceeds to AdminAuthGuard.
    // Returning false would cause NestJS to throw ForbiddenException(403) immediately,
    // preventing AdminAuthGuard from ever running. AdminAuthGuard validates the Bearer
    // token + session cookie and rejects unauthenticated requests itself.
    if (isAdmin) return true;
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
