import { setSentryClient } from './sentry';

/**
 * Optional Sentry + OpenTelemetry bootstrap.
 * Safe no-op when packages / env are absent.
 */
export async function initObservability(): Promise<void> {
  const dynamicImport = new Function('m', 'return import(m)') as (
    m: string,
  ) => Promise<Record<string, unknown>>;

  const dsn = process.env.SENTRY_DSN;
  if (dsn) {
    try {
      const Sentry = (await dynamicImport('@sentry/node')) as unknown as {
        init: (opts: Record<string, unknown>) => void;
        captureException: (err: unknown, hint?: Record<string, unknown>) => void;
      };
      Sentry.init({
        dsn,
        environment: process.env.OPS_ENVIRONMENT || process.env.NODE_ENV || 'development',
        tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? 0.1),
      });
      // Init alone reported nothing: the global exception filter catches every
      // error before Sentry's own handlers can see it. Hand the client to the
      // accessor the filter and the process-level handlers actually call.
      setSentryClient(Sentry);
      console.log('[ops] Sentry error reporting enabled');
    } catch {
      console.warn('[ops] @sentry/node not installed — skipping Sentry init');
    }
  }

  const otlp = process.env.OTEL_EXPORTER_OTLP_ENDPOINT;
  if (otlp) {
    try {
      const { NodeSDK } = (await dynamicImport('@opentelemetry/sdk-node')) as {
        NodeSDK: new (opts: Record<string, unknown>) => {
          start: () => Promise<void> | void;
          shutdown: () => Promise<void>;
        };
      };
      const { OTLPTraceExporter } = (await dynamicImport(
        '@opentelemetry/exporter-trace-otlp-http',
      )) as {
        OTLPTraceExporter: new (opts: { url: string }) => unknown;
      };
      const { getNodeAutoInstrumentations } = (await dynamicImport(
        '@opentelemetry/auto-instrumentations-node',
      )) as {
        getNodeAutoInstrumentations: () => unknown;
      };
      const sdk = new NodeSDK({
        traceExporter: new OTLPTraceExporter({ url: otlp }),
        instrumentations: [getNodeAutoInstrumentations()],
      });
      await sdk.start();
      process.on('SIGTERM', () => {
        void sdk.shutdown();
      });
    } catch {
      console.warn('[ops] OpenTelemetry packages not installed — skipping OTel init');
    }
  }
}
