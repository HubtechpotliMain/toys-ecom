import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import type { ApiResponse, PaginationMeta } from '@repo/types';

@Injectable()
export class ApiResponseInterceptor<T> implements NestInterceptor<T, ApiResponse<T>> {
  intercept(_context: ExecutionContext, next: CallHandler<T>): Observable<ApiResponse<T>> {
    return next.handle().pipe(
      map((data): ApiResponse<T> => {
        if (data && typeof data === 'object' && 'success' in data) {
          return data as unknown as ApiResponse<T>;
        }
        if (data && typeof data === 'object' && 'data' in data) {
          const wrapped = data as { data: T; meta?: PaginationMeta | null };
          return {
            success: true,
            data: wrapped.data,
            meta: wrapped.meta ?? null,
            error: null,
          };
        }
        return { success: true, data, error: null };
      }),
    );
  }
}
