import { ExecutionContext, Injectable } from '@nestjs/common';
import { ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';

/** Skip rate limits on health/metrics probes so orchestrators don't trip global throttles. */
@Injectable()
export class AppThrottlerGuard extends ThrottlerGuard {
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
