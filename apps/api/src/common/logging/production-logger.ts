import { ConsoleLogger, LogLevel } from '@nestjs/common';

const SUPPRESSED_CONTEXTS = new Set([
  'RoutesResolver',
  'RouterExplorer',
  'InstanceLoader',
]);

/**
 * Production logger — drops Nest route-mapping noise that hits Railway log rate limits.
 * Keeps error / warn / log for app start, Redis, Meili, DB.
 */
export class ProductionLogger extends ConsoleLogger {
  constructor(context?: string) {
    super(context ?? 'App', {
      logLevels: (process.env.NODE_ENV === 'production'
        ? (['error', 'warn', 'log'] as LogLevel[])
        : (['error', 'warn', 'log', 'debug', 'verbose'] as LogLevel[])),
    });
  }

  protected override formatMessage(
    logLevel: LogLevel,
    message: unknown,
    pidMessage: string,
    formattedLogLevel: string,
    contextMessage: string,
    timestampDiff: string,
  ): string {
    return super.formatMessage(
      logLevel,
      message,
      pidMessage,
      formattedLogLevel,
      contextMessage,
      timestampDiff,
    );
  }

  override log(message: unknown, context?: string): void {
    if (context && SUPPRESSED_CONTEXTS.has(context) && process.env.NODE_ENV === 'production') {
      return;
    }
    super.log(message, context);
  }

  override debug(message: unknown, context?: string): void {
    if (process.env.NODE_ENV === 'production') return;
    super.debug(message, context);
  }

  override verbose(message: unknown, context?: string): void {
    if (process.env.NODE_ENV === 'production') return;
    super.verbose(message, context);
  }
}
