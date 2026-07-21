import type { NextFunction, Request, Response } from 'express';
import type { INestApplication } from '@nestjs/common';
import { SecurityHeadersService } from '../../modules/security/engines/security-headers.service';

/**
 * Applies policy-driven security headers on every response.
 * Complements Helmet — does not replace auth.
 */
export function createSecurityHeadersMiddleware(app: INestApplication) {
  let cached: Record<string, string> | null = null;
  let cachedAt = 0;
  const TTL_MS = 60_000;

  return async (_req: Request, res: Response, next: NextFunction) => {
    try {
      const now = Date.now();
      if (!cached || now - cachedAt > TTL_MS) {
        const headersService = app.get(SecurityHeadersService);
        cached = await headersService.resolveHeaders();
        cachedAt = now;
      }
      if (cached) {
        for (const [key, value] of Object.entries(cached)) {
          if (!res.getHeader(key)) {
            res.setHeader(key, value);
          }
        }
      }
    } catch {
      // never block requests on header resolution failure
    }
    next();
  };
}
