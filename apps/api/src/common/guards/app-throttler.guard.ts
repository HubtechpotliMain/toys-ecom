import { ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { ThrottlerGuard, ThrottlerModuleOptions, ThrottlerStorage } from '@nestjs/throttler';
import type { Request } from 'express';
import { AppConfigService } from '../../config/config.service';

/**
 * Global rate limiter.
 *
 * Skips health/metrics probes so orchestrators don't trip the ceiling, and
 * keys *authenticated* customer traffic by user id instead of source IP:
 * Indian mobile carriers put thousands of subscribers behind one CGNAT
 * address, so an IP-keyed 300/min budget is shared by a whole tower's worth
 * of shoppers. The token is verified (signature + expiry) before it is
 * trusted as a key — an unverified header would let a caller mint a fresh
 * bucket per request. Anonymous and admin traffic keep the IP key.
 */
@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
  constructor(
    options: ThrottlerModuleOptions,
    storageService: ThrottlerStorage,
    reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly config: AppConfigService,
  ) {
    super(options, storageService, reflector);
  }

  protected override async getTracker(req: Record<string, unknown>): Promise<string> {
    const request = req as unknown as Request;
    const auth = request.headers?.authorization;
    if (typeof auth === 'string' && auth.startsWith('Bearer ')) {
      try {
        const payload = this.jwt.verify<{ sub?: string; type?: string }>(auth.slice(7), {
          secret: this.config.jwtAccessSecret,
        });
        if (payload?.type === 'user' && payload.sub) return `user:${payload.sub}`;
      } catch {
        // Invalid/expired/admin token — fall through to the IP key.
      }
    }
    return request.ip ?? request.socket?.remoteAddress ?? 'anonymous';
  }

  protected override async shouldSkip(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request>();
    const path = req.path || req.url?.split('?')[0] || '';
    if (
      path.includes('/health') ||
      path.includes('/ops/health') ||
      path.includes('/ops/metrics')
    ) {
      return true;
    }
    return super.shouldSkip(context);
  }
}
