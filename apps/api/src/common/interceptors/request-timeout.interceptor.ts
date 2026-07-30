import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
  RequestTimeoutException,
} from '@nestjs/common';
import { Observable, TimeoutError, throwError } from 'rxjs';
import { catchError, timeout } from 'rxjs/operators';
import { AppConfigService } from '../../config/config.service';

@Injectable()
export class RequestTimeoutInterceptor implements NestInterceptor {
  constructor(private readonly config: AppConfigService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<{ path?: string; url?: string }>();
    const path = req.path || req.url?.split('?')[0] || '';
    const isLongRunning =
      path.includes('/ai/') ||
      path.includes('/admin/media/upload') ||
      path.includes('/plm/import') ||
      path.includes('/plm/products/');
    const ms = isLongRunning ? this.config.httpRequestTimeoutMs * 4 : this.config.httpRequestTimeoutMs;

    return next.handle().pipe(
      timeout(ms),
      catchError((err) => {
        if (err instanceof TimeoutError) {
          return throwError(() => new RequestTimeoutException(`Request exceeded ${ms}ms`));
        }
        return throwError(() => err);
      }),
    );
  }
}
