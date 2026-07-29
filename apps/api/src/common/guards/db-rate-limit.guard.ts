import {
  CanActivate,
  ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { RateLimitEngineService } from '../../modules/performance/engines/rate-limit-engine.service';

/**
 * Global guard — applies DB `rate_limit_rules` via RateLimitEngine.matchAndCheck.
 * Complements Nest ThrottlerGuard (fixed global ceiling).
 */
@Injectable()
export class DbRateLimitGuard implements CanActivate {
  constructor(private readonly rateLimits: RateLimitEngineService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<Request & { user?: { sub?: string } }>();
    const res = context.switchToHttp().getResponse<Response>();

    const path = req.path || req.url?.split('?')[0] || '/';
    if (path.includes('/health') || path.includes('/ops/health') || path.includes('/ops/metrics')) {
      return true;
    }
    const method = req.method || 'GET';
    const identifier =
      req.user?.sub ||
      (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim() ||
      req.ip ||
      'anonymous';

    const result = await this.rateLimits.matchAndCheck(path, method, identifier);
    if (result.matched) {
      res.setHeader('X-RateLimit-Limit', String(result.limit ?? ''));
      res.setHeader('X-RateLimit-Remaining', String(result.remaining ?? ''));
      res.setHeader('X-RateLimit-Rule', result.matched);
    }

    if (!result.allowed) {
      throw new HttpException(
        {
          success: false,
          error: { code: 'RATE_LIMITED', message: 'Too many requests' },
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    return true;
  }
}
