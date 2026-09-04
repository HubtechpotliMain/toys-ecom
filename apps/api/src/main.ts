import { createRequire } from 'module';
import { existsSync } from 'fs';
import { resolve } from 'path';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe, VersioningType } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import { ApiResponseInterceptor } from './common/interceptors/api-response.interceptor';
import { AppConfigService } from './config/config.service';
import { compressionMiddleware } from './common/middleware/compression.middleware';
import { requestIdMiddleware } from './common/middleware/request-id.middleware';
import { createSecurityHeadersMiddleware } from './common/middleware/security-headers.middleware';
import { ProductionLogger } from './common/logging/production-logger';
import { isAllowedCorsOrigin } from './config/cors.utils';
import { RedisService } from './redis/redis.module';
import { captureException } from './common/observability/sentry';
import { QueueService } from './queue/queue.module';

const requireFromHere = createRequire(__filename);

async function applyPendingMigrations() {
  // BOOT_MIGRATE=false lets a developer boot this build against a shared
  // database (profiling, resilience drills) without migrating it. The Railway
  // start command runs run-migrate.cjs explicitly and the default here stays
  // "migrate", so production deploys are unchanged.
  if (process.env.BOOT_MIGRATE === 'false') {
    console.warn('[migrate] BOOT_MIGRATE=false — skipping boot migration');
    return;
  }
  // Railway/Nixpacks often start `node dist/main.js` and skip Dockerfile CMD.
  // Always attempt migrate-on-boot so schema stays ahead of catalog queries.
  const candidates = [
    resolve(__dirname, '../../../database/scripts/run-migrate.cjs'),
    resolve(process.cwd(), 'database/scripts/run-migrate.cjs'),
    resolve(process.cwd(), '../../database/scripts/run-migrate.cjs'),
  ];
  const script = candidates.find((p) => existsSync(p));
  if (!script) {
    console.warn('[migrate] run-migrate.cjs not found — skipping boot migration');
    return;
  }
  try {
    const { main } = requireFromHere(script) as { main: () => Promise<void> };
    await main();
  } catch (err) {
    console.error('[migrate] Boot migration failed', err);
    if (process.env.NODE_ENV === 'production') {
      console.error('[migrate] Refusing to start API in production with a failed schema migration');
      process.exit(1);
    }
    console.warn('[migrate] Continuing in non-production despite migration failure');
  }
}

async function bootstrap() {
  const { initObservability } = await import('./common/observability/init-observability');
  await initObservability();
  await applyPendingMigrations();

  const app = await NestFactory.create(AppModule, {
    rawBody: true,
    bufferLogs: true,
    logger: new ProductionLogger(),
  });
  app.useLogger(new ProductionLogger());
  const config = app.get(AppConfigService);

  // Refuse to start a production instance whose admin authentication is
  // misconfigured. The alternative — discovering it when an administrator
  // cannot sign in, or worse, when a customer token is accepted by an admin
  // route — is strictly worse than failing here.
  config.assertProductionSecrets();

  // Trust exactly one hop (Railway's own edge proxy, which terminates TLS in
  // front of this process). Without this, Express takes X-Forwarded-For
  // straight from the client with zero validation — DbRateLimitGuard used it
  // to key rate limits, so any anonymous request could set an arbitrary/
  // rotating X-Forwarded-For value to get a fresh bucket every time,
  // bypassing rate limiting on guest checkout, coupon-apply, search, etc.
  // Trusting exactly 1 proxy makes Express resolve req.ip from the
  // *last* hop appended by our own trusted proxy, ignoring anything the
  // client prepended into the same header.
  app.getHttpAdapter().getInstance().set('trust proxy', 1);

  app.use(
    helmet({
      // Admin/web are on different origins (Vercel) than the API (Railway).
      // Helmet's default CORP "same-origin" can make credentialed fetch fail in browsers.
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );
  app.use(createSecurityHeadersMiddleware(app));
  app.use(requestIdMiddleware);
  app.use(compressionMiddleware);
  app.use(cookieParser());
  app.enableCors({
    origin: (origin, callback) => {
      if (
        !origin ||
        isAllowedCorsOrigin(origin, config.corsOrigins, {
          vercelScopes: config.corsVercelScopes,
          allowLocalhost: config.corsAllowLocalhost,
        })
      ) {
        callback(null, true);
        return;
      }
      callback(null, false);
    },
    credentials: true,
  });
  app.setGlobalPrefix('v1');
  app.enableVersioning({ type: VersioningType.URI });

  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
  app.useGlobalInterceptors(new ApiResponseInterceptor());

  app.enableShutdownHooks();

  if (config.nodeEnv !== 'production') {
    const swagger = new DocumentBuilder()
      .setTitle('Toy E-Commerce API')
      .setDescription('REST API for toy e-commerce platform')
      .setVersion('1.0')
      .addBearerAuth()
      .build();
    SwaggerModule.setup('v1/docs', app, SwaggerModule.createDocument(app, swagger));
  }

  const server = await app.listen(config.apiPort);
  server.setTimeout(config.httpRequestTimeoutMs * 4);

  const redis = app.get(RedisService);
  const queues = app.get(QueueService);
  const redisStatus = config.redisUrl
    ? redis.usingMemoryFallback
      ? 'memory-fallback'
      : 'connected'
    : 'not-configured';

  console.log('[startup] Server started');
  console.log(`[startup] PORT=${config.apiPort}`);
  console.log(`[startup] NODE_ENV=${process.env.NODE_ENV ?? 'development'}`);
  console.log(`[startup] API_URL=${config.apiUrl}`);
  console.log(`[startup] Redis=${redisStatus}`);
  console.log(`[startup] Database=configured`);
  console.log(
    `[startup] Meilisearch=${config.searchEnabled && config.meilisearchHost ? 'configured' : 'disabled'}`,
  );
  console.log(`[startup] Queues=${queues.enabled ? 'on' : 'off'}`);
  console.log(`[startup] Health live=${config.apiUrl}/v1/health/live`);
  console.log(`[startup] Health ready=${config.apiUrl}/v1/health/ready`);
  console.log(`[startup] Debug runtime=${config.apiUrl}/v1/debug/runtime`);
  console.log(`API running on ${config.apiUrl}/v1`);

  const shutdown = async (signal: string) => {
    console.log(`[shutdown] ${signal} — draining connections`);
    try {
      await app.close();
    } catch (err) {
      console.error('[shutdown] error during close', err);
      process.exit(1);
    }
    process.exit(0);
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));

  // Side-effect promises (search sync, analytics) must never crash Railway mid-request.
  // Log and continue — masking is not the goal; surviving optional failures is.
  process.on('unhandledRejection', (reason) => {
    console.error(
      '[unhandledRejection]',
      reason instanceof Error ? reason.stack ?? reason.message : reason,
    );
    captureException(reason, { source: 'unhandledRejection' });
  });
  process.on('uncaughtException', (err) => {
    console.error('[uncaughtException]', err.stack ?? err.message);
    captureException(err, { source: 'uncaughtException' });
    // After an uncaught exception the process is in an undefined state — a
    // half-applied mutation, a released-but-still-referenced handle. Continuing
    // to serve orders and payments from it is worse than a restart, and Railway
    // restarts on a non-zero exit. Give the report a moment to flush first.
    setTimeout(() => process.exit(1), 1_000).unref();
  });
}
bootstrap();
