import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { AppConfigService } from '../../config/config.service';
import { IS_ADMIN_KEY, IS_PUBLIC_KEY } from '../decorators';
import type { JwtPayload } from '../decorators/current-user.decorator';
import { AdminAuthRepository } from '../../modules/admin-auth/admin-auth.repository';
import { AuthCookieService } from '../../modules/auth/auth-cookie.service';
import { hashToken } from '@repo/utils';

@Injectable()
export class AdminAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly config: AppConfigService,
    private readonly reflector: Reflector,
    private readonly adminRepo: AdminAuthRepository,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    const isAdmin = this.reflector.getAllAndOverride<boolean>(IS_ADMIN_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic && !isAdmin) return true;
    if (!isAdmin) return true;

    const request = context.switchToHttp().getRequest<Request & { user?: JwtPayload }>();
    const authHeader = request.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Admin authentication required');
    }

    const token = authHeader.slice(7);
    try {
      const payload = await this.jwtService.verifyAsync<JwtPayload>(token, {
        secret: this.config.jwtAdminSecret,
      });
      if (payload.type !== 'admin') {
        throw new UnauthorizedException('Invalid admin token');
      }

      // Require the session cookie — a valid JWT alone is insufficient.
      // This ensures that revoked sessions and stolen tokens from XSS cannot be replayed
      // because the attacker would also need the HttpOnly session cookie.
      const sessionToken = request.cookies?.[AuthCookieService.ADMIN_REFRESH_COOKIE] as
        | string
        | undefined;
      if (!sessionToken) {
        throw new UnauthorizedException('Admin session cookie required');
      }
      const [session] = await this.adminRepo.findActiveSessionByHash(hashToken(sessionToken));
      if (!session || session.adminUserId !== payload.sub) {
        throw new UnauthorizedException('Admin session expired or revoked');
      }

      request.user = payload;
      return true;
    } catch (err) {
      if (err instanceof UnauthorizedException) throw err;
      throw new UnauthorizedException('Invalid or expired admin token');
    }
  }
}
