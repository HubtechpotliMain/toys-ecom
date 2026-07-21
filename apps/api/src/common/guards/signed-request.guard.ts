import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { signHmacSha256, timingSafeEqualHex } from '@repo/utils';
import { AppConfigService } from '../../config/config.service';

export const REQUIRE_SIGNED_REQUEST = 'requireSignedRequest';
export const RequireSignedRequest = () => SetMetadata(REQUIRE_SIGNED_REQUEST, true);

/**
 * HMAC signed request verification.
 * Headers: X-Signature (hex HMAC-SHA256), X-Timestamp (unix seconds), X-Api-Key (optional)
 * Payload: `${timestamp}.${method}.${path}.${rawBody}`
 */
@Injectable()
export class SignedRequestGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly config: AppConfigService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<boolean>(REQUIRE_SIGNED_REQUEST, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!required) return true;

    const req = context.switchToHttp().getRequest<Request & { rawBody?: Buffer }>();
    const signature = req.headers['x-signature'] as string | undefined;
    const timestamp = req.headers['x-timestamp'] as string | undefined;

    if (!signature || !timestamp) {
      throw new UnauthorizedException('Signed request headers required');
    }

    const ts = Number(timestamp);
    if (!Number.isFinite(ts) || Math.abs(Date.now() / 1000 - ts) > 300) {
      throw new UnauthorizedException('Signed request timestamp expired');
    }

    const rawBody =
      req.rawBody?.toString('utf8') ??
      (typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {}));
    const path = req.originalUrl?.split('?')[0] ?? req.path;
    const payload = `${timestamp}.${req.method.toUpperCase()}.${path}.${rawBody}`;
    const expected = signHmacSha256(payload, this.config.apiSigningSecret);

    if (!timingSafeEqualHex(signature, expected)) {
      throw new UnauthorizedException('Invalid request signature');
    }

    return true;
  }
}
