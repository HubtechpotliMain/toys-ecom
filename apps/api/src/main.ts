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
import { isAllowedCorsOrigin } from './config/cors.utils';

const requireFromHere = createRequire(__filename);

async function applyPendingMigrations() {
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
    console.error('[migrate] Boot migration failed — API will still start', err);
  }
}

async function bootstrap() {
  const { initObservability } = await import('./common/observability/init-observability');
  await initObservability();
  await applyPendingMigrations();

  const app = await NestFactory.create(AppModule, { rawBody: true });
  const config = app.get(AppConfigService);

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
      if (!origin || isAllowedCorsOrigin(origin, config.corsOrigins)) {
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

  const swagger = new DocumentBuilder()
    .setTitle('Toy E-Commerce API')
    .setDescription('REST API for toy e-commerce platform')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('v1/docs', app, SwaggerModule.createDocument(app, swagger));

  await app.listen(config.apiPort);
  console.log(`API running on ${config.apiUrl}/v1`);
}
bootstrap();
