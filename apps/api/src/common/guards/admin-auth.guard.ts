import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { hashToken } from '@repo/utils';
import { ADMIN_STATUS } from '@repo/database';
import { AppConfigService } from '../../config/config.service';
import { IS_ADMIN_KEY, IS_PUBLIC_KEY } from '../decorators';
import type { JwtPayload } from '../decorators/current-user.decorator';
import { AdminAuthRepository } from '../../modules/admin-auth/admin-auth.repository';
import { AdminSessionService } from '../../modules/admin-auth/admin-session.service';
import { AuthCookieService } from '../../modules/auth/auth-cookie.service';

/** Session context attached to the request for downstream guards and handlers. */
export interface AdminRequestSession {
  id: string;
  stepUpVerifiedAt: Date | null;
  mfaVerifiedAt: Date | null;
}

export type AdminRequest = Request & {
  user?: JwtPayload;
  adminSession?: AdminRequestSession;
};

/**
 * Authenticates admin requests.
 *
 * Three independent things must hold, and all three are re-checked on EVERY
 * request rather than trusted from the token:
 *
 *   1. A valid, unexpired admin JWT signed with the dedicated admin secret.
 *   2. An `admin_refresh_token` cookie naming a live, unrevoked session row
 *      owned by the same admin. This is what makes revocation immediate and
 *      server-side: deleting a cookie is not a sign-out, revoking the row is.
 *      It also means a token stolen via XSS is useless without the HttpOnly
 *      cookie.
 *   3. The account is still ACTIVE and its `security_version` still matches the
 *      value baked into the token. Any privilege or credential change bumps
 *      that column, so a token minted before a demotion, disable, password
 *      reset or 2FA reset is rejected on the very next call — a 180-day session
 *      never means 180-day privilege.
 */
@Injectable()
export class AdminAuthGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly config: AppConfigService,
    private readonly reflector: Reflector,
    private readonly adminRepo: AdminAuthRepository,
    private readonly sessions: AdminSessionService,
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

    const request = context.switchToHttp().getRequest<AdminRequest>();
    const authHeader = request.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      throw new UnauthorizedException('Admin authentication required');
    }

    const token = authHeader.slice(7);
    try {
      const payload = await this.jwtService.verifyAsync<JwtPayload>(token, {
        secret: this.config.jwtAdminSecret,
      });
      // `admin_mfa` challenge tokens are signed with the same key but are not
      // access tokens; only a full `admin` token authenticates an API call.
      if (payload.type !== 'admin') {
        throw new UnauthorizedException('Invalid admin token');
      }

      const sessionToken = request.cookies?.[AuthCookieService.ADMIN_REFRESH_COOKIE] as
        | string
        | undefined;
      if (!sessionToken) {
        throw new UnauthorizedException('Admin session cookie required');
      }

      // Session and account state in one query — this runs on every admin
      // request, so it must not cost two round trips.
      const presentedHash = hashToken(sessionToken);
      const [found] = await this.adminRepo.findSessionWithAdminByAnyHash(presentedHash);
      if (!found || found.session.adminUserId !== payload.sub || found.deletedAt) {
        throw new UnauthorizedException('Admin session expired or revoked');
      }

      // The cookie may be the current credential, a successor being presented
      // for the first time (which promotes it), or the one just retired inside
      // its grace window. `AdminSessionService` owns that decision so request
      // authentication and refresh can never disagree.
      const outcome = await this.sessions.authenticateRow(found.session, presentedHash);
      if (outcome.status !== 'ok') {
        throw new UnauthorizedException('Admin session expired or revoked');
      }
      const context = {
        sessionId: outcome.session.id,
        stepUpVerifiedAt: outcome.session.stepUpVerifiedAt,
        mfaVerifiedAt: outcome.session.mfaVerifiedAt,
        adminStatus: found.adminStatus,
        securityVersion: found.securityVersion,
      };

      // Bind the token to the session it was issued for, so an access token
      // captured from one device cannot be replayed alongside another device's
      // cookie.
      if (payload.sid && payload.sid !== context.sessionId) {
        throw new UnauthorizedException('Admin session mismatch');
      }

      if (context.adminStatus !== ADMIN_STATUS.ACTIVE) {
        throw new UnauthorizedException('This admin account is no longer active');
      }
      if (payload.sv != null && payload.sv !== context.securityVersion) {
        // Privileges or credentials changed after this token was minted. The
        // client's silent refresh will mint a current one immediately.
        throw new UnauthorizedException('Admin credentials changed — refreshing session');
      }

      request.user = payload;
      request.adminSession = {
        id: context.sessionId,
        stepUpVerifiedAt: context.stepUpVerifiedAt,
        mfaVerifiedAt: context.mfaVerifiedAt,
      };
      return true;
    } catch (err) {
      if (err instanceof UnauthorizedException) throw err;
      throw new UnauthorizedException('Invalid or expired admin token');
    }
  }
}
