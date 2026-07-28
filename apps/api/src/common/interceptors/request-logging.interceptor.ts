import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { requestContext } from '../observability/request-context';

/** Structured request logging: URL, duration, status, request ID. */
@Injectable()
export class RequestLoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<{
      method?: string;
      originalUrl?: string;
      url?: string;
    }>();
    const res = context.switchToHttp().getResponse<{ statusCode?: number }>();
    const ctx = requestContext.getStore();
    const method = req.method ?? 'GET';
    const path = req.originalUrl ?? req.url ?? 'unknown';
    const requestId = ctx?.requestId ?? 'unknown';
    const started = Date.now();

    return next.handle().pipe(
      tap({
        next: () => {
          const durationMs = Date.now() - started;
          const status = res.statusCode ?? 200;
          const level = status >= 500 ? 'error' : status >= 400 ? 'warn' : 'log';
          this.logger[level](
            JSON.stringify({
              requestId,
              method,
              path,
              status,
              durationMs,
            }),
          );
        },
        error: (err: unknown) => {
          const durationMs = Date.now() - started;
          const message = err instanceof Error ? err.message : String(err);
          const stack = err instanceof Error ? err.stack : undefined;
          this.logger.error(
            JSON.stringify({
              requestId,
              method,
              path,
              status: res.statusCode ?? 500,
              durationMs,
              error: message,
              stack: process.env.NODE_ENV === 'production' ? undefined : stack,
            }),
          );
        },
      }),
    );
  }
}
