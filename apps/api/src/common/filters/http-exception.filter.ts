import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  Optional,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import type { ApiResponse } from '@repo/types';
import {
  isCheckViolation,
  isForeignKeyViolation,
  isInvalidTextRepresentation,
  isNotNullViolation,
  isUniqueViolation,
} from '@repo/database';
import { ZodError } from 'zod';
import { ErrorTrackerService } from '../../modules/performance/engines/error-tracker.service';
import { captureException } from '../observability/sentry';

@Catch()
@Injectable()
export class HttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpExceptionFilter.name);

  constructor(@Optional() private readonly errors?: ErrorTrackerService) {}

  /**
   * Postgres driver errors that we answer with a 4xx still need a server-side
   * record, or the cause is lost entirely. drizzle-orm >=0.44 hides the real
   * driver error in `.cause`, so unwrap that too.
   */
  private logDriverError(exception: unknown, request: Request) {
    const where = `${request.method} ${request.originalUrl ?? request.url}`;
    const err = exception instanceof Error ? exception : null;
    const cause = (exception as { cause?: unknown } | null)?.cause;
    const causeMessage = cause instanceof Error ? cause.message : cause ? JSON.stringify(cause) : undefined;
    this.logger.warn(
      `${where} rejected by Postgres: ${err?.message ?? String(exception)}` +
        (causeMessage ? ` | caused by: ${causeMessage}` : ''),
    );
  }

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_ERROR';
    let message = 'Something went wrong. Please try again.';
    let details: Array<{ field: string; message: string }> | undefined;
    let stack: string | undefined;

    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse();
      let meta: Record<string, unknown> | undefined;
      if (typeof body === 'string') {
        message = body;
        code = HttpStatus[status] ?? 'HTTP_ERROR';
      } else if (typeof body === 'object' && body !== null) {
        const obj = body as Record<string, unknown>;
        message = (obj['message'] as string) ?? message;
        // Services pass structured errors as { code, message, details }.
        // The legacy shape used { error, message } — support both.
        code = (typeof obj['code'] === 'string' ? obj['code'] : undefined)
          ?? (typeof obj['error'] === 'string' ? obj['error'] : undefined)
          ?? HttpStatus[status] ?? 'HTTP_ERROR';
        if (Array.isArray(obj['message'])) {
          details = (obj['message'] as string[]).map((m) => ({ field: 'general', message: m }));
          message = 'Validation failed';
          code = 'VALIDATION_ERROR';
        }
        if (obj['meta'] && typeof obj['meta'] === 'object') {
          meta = obj['meta'] as Record<string, unknown>;
        }
        if (Array.isArray(obj['details'])) {
          details = obj['details'] as Array<{ field: string; message: string }>;
        }
      }

      const errorBody: ApiResponse<null> = {
        success: false,
        data: null,
        error: { code, message, details, ...(meta ? { meta } : {}) },
      };
      this.errors?.track({
        status,
        code,
        message,
        path: request.originalUrl ?? request.url,
        method: request.method,
      });
      response.status(status).json(errorBody);
      return;
    } else if (isUniqueViolation(exception)) {
      status = HttpStatus.CONFLICT;
      code = 'CONFLICT';
      message = 'A record with these details already exists';
    } else if (isForeignKeyViolation(exception)) {
      status = HttpStatus.BAD_REQUEST;
      code = 'INVALID_REFERENCE';
      message = 'A referenced record was not found';
    } else if (isCheckViolation(exception)) {
      status = HttpStatus.BAD_REQUEST;
      code = 'CONSTRAINT_VIOLATION';
      message = 'A request constraint was violated';
    } else if (isInvalidTextRepresentation(exception)) {
      // 22P02 — a path/query/body value that cannot be parsed into its column
      // type, overwhelmingly a non-uuid id in a route param (the admin calling
      // /admin/blogs/new/publish before the draft exists produced exactly this,
      // and it surfaced to the operator as an unexplained 500). The request is
      // malformed, not a server fault, so it must not be reported as one.
      status = HttpStatus.BAD_REQUEST;
      code = 'INVALID_IDENTIFIER';
      message = 'A value in the request is not valid for its field.';
      // Downgrading the status must not also lose the diagnosis: the driver
      // message names the column and the offending literal, which is the only
      // thing that makes one of these debuggable. It stays server-side.
      this.logDriverError(exception, request);
    } else if (isNotNullViolation(exception)) {
      status = HttpStatus.BAD_REQUEST;
      code = 'MISSING_REQUIRED_FIELD';
      message = 'A required field was missing.';
      this.logDriverError(exception, request);
    } else if (exception instanceof ZodError) {
      status = HttpStatus.BAD_REQUEST;
      code = 'VALIDATION_ERROR';
      message = 'Validation failed';
      details = exception.issues.map((issue) => ({
        field: issue.path.join('.') || 'general',
        message: issue.message,
      }));
    } else if (exception instanceof Error) {
      this.logger.error(exception.message, exception.stack);
      // drizzle-orm >=0.44 wraps the real driver/Postgres error in `.cause` instead of
      // exposing it directly (see database/src/lib/errors.ts) — log it too, or the actual
      // root cause (bad column, type mismatch, etc.) never reaches server-side logs at all.
      const cause = (exception as { cause?: unknown }).cause;
      if (cause instanceof Error) {
        this.logger.error(`Caused by: ${cause.message}`, cause.stack);
      } else if (cause) {
        this.logger.error(`Caused by: ${JSON.stringify(cause)}`);
      }
      // Never forward raw DB/driver error messages to clients — they leak schema details.
      // Log server-side and return a generic message.
      stack = exception.stack;
    }

    this.errors?.track({
      status,
      code,
      message,
      path: request.originalUrl ?? request.url,
      method: request.method,
      stack: status >= 500 ? stack : undefined,
    });

    // Server faults go to Sentry. This filter catches every exception before it
    // can reach Sentry's own global handlers, so without an explicit call here
    // nothing was ever reported. 4xx is deliberately excluded — client mistakes
    // are not incidents and would drown the signal.
    if (status >= 500) {
      captureException(exception, {
        path: request.originalUrl ?? request.url,
        method: request.method,
        code,
        requestId: request.headers['x-request-id'],
      });
    }

    const body: ApiResponse<null> = {
      success: false,
      data: null,
      error: { code, message, details },
    };

    response.status(status).json(body);
  }
}
