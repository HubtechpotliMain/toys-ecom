import { Injectable, Logger, type LogLevel } from '@nestjs/common';
import { getRequestId } from '../../../common/observability/request-context';

export type StructuredLog = {
  level: LogLevel | 'warn' | 'error' | 'info' | 'debug';
  message: string;
  requestId?: string;
  module?: string;
  durationMs?: number;
  meta?: Record<string, unknown>;
  timestamp: string;
};

/** Phase 17.5 — JSON structured logs with request correlation */
@Injectable()
export class StructuredLoggerService {
  private readonly nest = new Logger('StructuredLogger');
  private readonly recent: StructuredLog[] = [];
  private readonly maxRecent = 200;

  log(message: string, meta?: Record<string, unknown>, module?: string) {
    this.emit('log', message, meta, module);
  }

  warn(message: string, meta?: Record<string, unknown>, module?: string) {
    this.emit('warn', message, meta, module);
  }

  error(message: string, meta?: Record<string, unknown>, module?: string) {
    this.emit('error', message, meta, module);
  }

  debug(message: string, meta?: Record<string, unknown>, module?: string) {
    this.emit('debug', message, meta, module);
  }

  recentLogs(limit = 50) {
    return this.recent.slice(0, limit);
  }

  private emit(
    level: StructuredLog['level'],
    message: string,
    meta?: Record<string, unknown>,
    module?: string,
  ) {
    const entry: StructuredLog = {
      level,
      message,
      requestId: getRequestId(),
      module,
      meta,
      timestamp: new Date().toISOString(),
    };
    this.recent.unshift(entry);
    if (this.recent.length > this.maxRecent) this.recent.length = this.maxRecent;

    const line = JSON.stringify(entry);
    if (level === 'error') this.nest.error(line);
    else if (level === 'warn') this.nest.warn(line);
    else if (level === 'debug') this.nest.debug(line);
    else this.nest.log(line);
  }
}
