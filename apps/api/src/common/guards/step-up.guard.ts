import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { REQUIRE_STEP_UP_KEY } from '../decorators';
import type { AdminRequest } from './admin-auth.guard';
import { AdminSessionService } from '../../modules/admin-auth/admin-session.service';

/**
 * Requires recent re-authentication for the most dangerous operations.
 *
 * Runs after `AdminAuthGuard`, which has already loaded the device session onto
 * the request. A session is "stepped up" for `ADMIN_STEP_UP_TTL_MS` after the
 * holder re-enters their password and a live TOTP code (and briefly after a
 * fresh sign-in, which is the same proof).
 *
 * The 403 carries `code: 'STEP_UP_REQUIRED'` so the admin UI can open the
 * re-authentication dialog and retry, rather than showing a dead-end
 * permission error.
 */
@Injectable()
export class StepUpGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<boolean>(REQUIRE_STEP_UP_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required) return true;

    const request = context.switchToHttp().getRequest<AdminRequest>();
    const session = request.adminSession;
    if (!session) {
      throw new ForbiddenException('Admin session required');
    }

    if (!AdminSessionService.hasFreshStepUp(session.stepUpVerifiedAt)) {
      // `error` (not `code`) is the key HttpExceptionFilter maps onto the
      // response's `error.code`, which is what the admin client matches on to
      // open the re-authentication dialog instead of showing a dead-end 403.
      throw new ForbiddenException({
        error: 'STEP_UP_REQUIRED',
        message: 'Confirm your password and authenticator code to continue.',
      });
    }
    return true;
  }
}
