import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { MetricsEngineService } from '../../modules/performance/engines/metrics-engine.service';
import { TraceEngineService } from '../../modules/performance/engines/trace-engine.service';

/** Records API latency + lightweight trace spans */
@Injectable()
export class PerformanceMetricsInterceptor implements NestInterceptor {
  constructor(
    private readonly metrics: MetricsEngineService,
    private readonly traces: TraceEngineService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<{
      method?: string;
      route?: { path?: string };
      url?: string;
    }>();
    const route = req.route?.path ?? req.url ?? 'unknown';
    const method = req.method ?? 'GET';
    const started = Date.now();
    const span = this.traces.startSpan(`http ${method} ${route}`);

    return next.handle().pipe(
      tap({
        next: () => {
          void this.metrics.recordLatency('api_latency', Date.now() - started, {
            route: `${method} ${route}`,
          });
          void span.end({ status: 'ok', route, method });
        },
        error: () => {
          void this.metrics.recordLatency('api_latency', Date.now() - started, {
            route: `${method} ${route}`,
            error: true,
          });
          void span.end({ status: 'error', route, method });
        },
      }),
    );
  }
}
