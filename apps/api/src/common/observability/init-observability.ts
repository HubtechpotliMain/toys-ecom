/**
 * Optional Sentry + OpenTelemetry bootstrap.
 * Safe no-op when packages / env are absent.
 */
export async function initObservability(): Promise<void> {
  const dsn = process.env.SENTRY_DSN;
  if (dsn) {
    try {
      const Sentry = await import('@sentry/node');
      Sentry.init({
        dsn,
        environment: process.env.OPS_ENVIRONMENT || process.env.NODE_ENV || 'development',
        tracesSampleRate: Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? 0.1),
      });
    } catch {
      console.warn('[ops] @sentry/node not installed — skipping Sentry init');
    }
  }

  const otlp = process.env.OTEL_EXPORTER_OTLP_ENDPOINT;
  if (otlp) {
    try {
      const { NodeSDK } = await import('@opentelemetry/sdk-node');
      const { OTLPTraceExporter } = await import('@opentelemetry/exporter-trace-otlp-http');
      const { getNodeAutoInstrumentations } = await import('@opentelemetry/auto-instrumentations-node');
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
