import type { Request, Response, NextFunction } from 'express';
import { createRequestId, requestContext } from '../observability/request-context';

/** Phase 17.5 — attach X-Request-Id and AsyncLocalStorage context */
export function requestIdMiddleware(req: Request, res: Response, next: NextFunction) {
  const incoming = req.headers['x-request-id'];
  const requestId =
    typeof incoming === 'string' && incoming.length > 0 ? incoming : createRequestId();
  res.setHeader('X-Request-Id', requestId);

  requestContext.run(
    {
      requestId,
      method: req.method,
      path: req.originalUrl ?? req.url,
      startedAt: Date.now(),
    },
    () => next(),
  );
}
