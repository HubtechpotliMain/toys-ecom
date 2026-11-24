import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { AuthCookieService } from '../../modules/auth/auth-cookie.service';
import { SKIP_CSRF_KEY } from '../decorators';

@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    const method = request.method.toUpperCase();
    if (['GET', 'HEAD', 'OPTIONS'].includes(method)) return true;

    const skip = this.reflector.getAllAndOverride<boolean>(SKIP_CSRF_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (skip) return true;

    const hasRefreshCookie =
      Boolean(request.cookies?.[AuthCookieService.REFRESH_COOKIE]) ||
      Boolean(request.cookies?.[AuthCookieService.ADMIN_REFRESH_COOKIE]);
    if (!hasRefreshCookie) return true;

    // X-Requested-With is attacker-settable from any fetch() call — not a reliable CSRF guard.
    const headerToken = request.headers['x-csrf-token'];
    const cookieToken = request.cookies?.[AuthCookieService.CSRF_COOKIE];
    if (
      typeof headerToken === 'string' &&
      typeof cookieToken === 'string' &&
      headerToken === cookieToken
    ) {
      return true;
    }

    throw new ForbiddenException('CSRF validation failed');
  }
}
