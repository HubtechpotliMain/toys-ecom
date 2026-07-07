import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const modules = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src', 'modules');
const src = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'src');
const created = [];
function w(rel, c, base = modules) {
  const f = path.join(base, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, c.trimStart() + '\n');
  created.push(rel);
}

// SEO
w('seo/seo.repository.ts', `import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { createDatabase, redirects, seoMetadata } from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class SeoRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  findByPath(path: string) { return this.db.select().from(seoMetadata).where(eq(seoMetadata.path, path)).limit(1); }
  findByEntity(type: string, id: string) { return this.db.select().from(seoMetadata).where(eq(seoMetadata.entityType, type)).limit(1); }
  upsert(d: typeof seoMetadata.$inferInsert) { return this.db.insert(seoMetadata).values(d).onConflictDoUpdate({ target: seoMetadata.path, set: { ...d, updatedAt: new Date() } }).returning(); }
  listRedirects() { return this.db.select().from(redirects).where(eq(redirects.isActive, true)); }
  findRedirect(from: string) { return this.db.select().from(redirects).where(eq(redirects.fromPath, from)).limit(1); }
  createRedirect(d: typeof redirects.$inferInsert) { return this.db.insert(redirects).values(d).returning(); }
  updateRedirect(id: string, d: Partial<typeof redirects.$inferInsert>) { return this.db.update(redirects).set({ ...d, updatedAt: new Date() }).where(eq(redirects.id, id)).returning(); }
}`);

w('seo/seo.service.ts', `import { Injectable, NotFoundException } from '@nestjs/common';
import { SeoRepository } from './seo.repository';
import { RedisService } from '../../redis/redis.module';
import { CACHE_TTL } from '../../common/constants';

@Injectable()
export class SeoService {
  constructor(private readonly repo: SeoRepository, private readonly redis: RedisService) {}

  async getMetadata(path: string) {
    const cached = await this.redis.getJson(\`seo:\${path}\`);
    if (cached) return cached;
    const [meta] = await this.repo.findByPath(path);
    if (meta) await this.redis.setJson(\`seo:\${path}\`, meta, CACHE_TTL.LONG);
    return meta ?? null;
  }

  upsertMetadata(data: Record<string, unknown>) {
    return this.repo.upsert(data as never);
  }

  async resolveRedirect(fromPath: string) {
    const [r] = await this.repo.findRedirect(fromPath);
    return r ?? null;
  }

  listRedirects() { return this.repo.listRedirects(); }
  createRedirect(data: Record<string, unknown>) { return this.repo.createRedirect(data as never); }
  updateRedirect(id: string, data: Record<string, unknown>) { return this.repo.updateRedirect(id, data as never); }
}`);

w('seo/seo.controller.ts', `import { Body, Controller, Get, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, Public, RequirePermissions } from '../../common/decorators';
import { SeoService } from './seo.service';

@ApiTags('seo')
@Controller()
export class SeoController {
  constructor(private readonly seo: SeoService) {}

  @Public() @Get('seo/metadata') metadata(@Query('path') path: string) { return this.seo.getMetadata(path); }
  @Public() @Get('seo/redirect') redirect(@Query('from') from: string) { return this.seo.resolveRedirect(from); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('seo:write') @Post('admin/seo/metadata') upsert(@Body() body: Record<string, unknown>) { return this.seo.upsertMetadata(body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('seo:read') @Get('admin/seo/redirects') listRedirects() { return this.seo.listRedirects(); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('seo:write') @Post('admin/seo/redirects') createRedirect(@Body() body: Record<string, unknown>) { return this.seo.createRedirect(body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('seo:write') @Patch('admin/seo/redirects/:id') updateRedirect(@Param('id') id: string, @Body() body: Record<string, unknown>) { return this.seo.updateRedirect(id, body); }
}`);

w('seo/seo.module.ts', `import { Module } from '@nestjs/common';
import { SeoController } from './seo.controller';
import { SeoRepository } from './seo.repository';
import { SeoService } from './seo.service';
@Module({ controllers: [SeoController], providers: [SeoService, SeoRepository] })
export class SeoModule {}`);

// ANALYTICS
w('analytics/analytics.service.ts', `import { Inject, Injectable } from '@nestjs/common';
import { count, eq, gte, sql } from 'drizzle-orm';
import { createDatabase, orders, products, users } from '@repo/database';
import { DRIZZLE } from '../../common/constants';
import { RedisService } from '../../redis/redis.module';
import { CACHE_TTL } from '../../common/constants';

@Injectable()
export class AnalyticsService {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>, private readonly redis: RedisService) {}
  private get db() { return this.drizzle.db; }

  async getDashboardStats() {
    const cached = await this.redis.getJson('analytics:dashboard');
    if (cached) return cached;

    const thirtyDaysAgo = new Date(Date.now() - 30 * 86400000);
    const [orderStats] = await this.db.select({
      totalOrders: count(),
      revenue: sql<string>\`COALESCE(SUM(\${orders.totalAmount}), 0)\`,
    }).from(orders).where(gte(orders.createdAt, thirtyDaysAgo));

    const [userStats] = await this.db.select({ totalUsers: count() }).from(users);
    const [productStats] = await this.db.select({ totalProducts: count() }).from(products).where(eq(products.isActive, true));

    const stats = {
      period: '30d',
      orders: Number(orderStats?.totalOrders ?? 0),
      revenue: orderStats?.revenue ?? '0',
      users: Number(userStats?.totalUsers ?? 0),
      activeProducts: Number(productStats?.totalProducts ?? 0),
    };
    await this.redis.setJson('analytics:dashboard', stats, CACHE_TTL.SHORT);
    return stats;
  }
}`);

w('analytics/analytics.controller.ts', `import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, RequirePermissions } from '../../common/decorators';
import { AnalyticsService } from './analytics.service';

@ApiTags('analytics')
@ApiBearerAuth()
@AdminOnly()
@Controller('admin/analytics')
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}
  @RequirePermissions('analytics:read') @Get('dashboard') dashboard() { return this.analytics.getDashboardStats(); }
}`);

w('analytics/analytics.module.ts', `import { Module } from '@nestjs/common';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';
@Module({ controllers: [AnalyticsController], providers: [AnalyticsService] })
export class AnalyticsModule {}`);

// AUDIT
w('audit/audit.repository.ts', `import { Inject, Injectable } from '@nestjs/common';
import { desc } from 'drizzle-orm';
import { auditLogs, createDatabase } from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class AuditRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  create(d: typeof auditLogs.$inferInsert) { return this.db.insert(auditLogs).values(d).returning(); }
  list(limit = 100, offset = 0) { return this.db.select().from(auditLogs).orderBy(desc(auditLogs.createdAt)).limit(limit).offset(offset); }
}`);

w('audit/audit.service.ts', `import { Injectable } from '@nestjs/common';
import { AuditRepository } from './audit.repository';

@Injectable()
export class AuditService {
  constructor(private readonly repo: AuditRepository) {}

  log(data: { adminUserId?: string; action: string; entityType: string; entityId?: string; oldValues?: unknown; newValues?: unknown; ipAddress?: string; userAgent?: string }) {
    return this.repo.create(data as never);
  }

  list(page = 1, limit = 50) {
    const offset = (page - 1) * limit;
    return this.repo.list(limit, offset);
  }
}`);

w('audit/audit.controller.ts', `import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, RequirePermissions } from '../../common/decorators';
import { AuditService } from './audit.service';

@ApiTags('audit')
@ApiBearerAuth()
@AdminOnly()
@Controller('admin/audit-logs')
export class AuditController {
  constructor(private readonly audit: AuditService) {}
  @RequirePermissions('audit:read') @Get() list(@Query('page') page?: number) { return this.audit.list(page); }
}`);

w('audit/audit.module.ts', `import { Global, Module } from '@nestjs/common';
import { AuditController } from './audit.controller';
import { AuditRepository } from './audit.repository';
import { AuditService } from './audit.service';
@Global()
@Module({ controllers: [AuditController], providers: [AuditService, AuditRepository], exports: [AuditService] })
export class AuditModule {}`);

// SETTINGS
w('settings/settings.repository.ts', `import { Inject, Injectable } from '@nestjs/common';
import { eq } from 'drizzle-orm';
import { createDatabase, featureFlags, settings } from '@repo/database';
import { DRIZZLE } from '../../common/constants';

@Injectable()
export class SettingsRepository {
  constructor(@Inject(DRIZZLE) private readonly drizzle: ReturnType<typeof createDatabase>) {}
  private get db() { return this.drizzle.db; }

  listSettings(publicOnly = false) {
    return publicOnly
      ? this.db.select().from(settings).where(eq(settings.isPublic, true))
      : this.db.select().from(settings);
  }
  findSetting(key: string) { return this.db.select().from(settings).where(eq(settings.key, key)).limit(1); }
  upsertSetting(d: typeof settings.$inferInsert) { return this.db.insert(settings).values(d).onConflictDoUpdate({ target: settings.key, set: { value: d.value, updatedAt: new Date() } }).returning(); }
  listFlags() { return this.db.select().from(featureFlags); }
  findFlag(key: string) { return this.db.select().from(featureFlags).where(eq(featureFlags.key, key)).limit(1); }
  upsertFlag(d: typeof featureFlags.$inferInsert) { return this.db.insert(featureFlags).values(d).onConflictDoUpdate({ target: featureFlags.key, set: { isEnabled: d.isEnabled, config: d.config, updatedAt: new Date() } }).returning(); }
}`);

w('settings/settings.service.ts', `import { Injectable } from '@nestjs/common';
import { SettingsRepository } from './settings.repository';
import { RedisService } from '../../redis/redis.module';
import { CACHE_TTL } from '../../common/constants';

@Injectable()
export class SettingsService {
  constructor(private readonly repo: SettingsRepository, private readonly redis: RedisService) {}

  async getPublicSettings() {
    const cached = await this.redis.getJson('settings:public');
    if (cached) return cached;
    const rows = await this.repo.listSettings(true);
    const map = Object.fromEntries(rows.map((r) => [r.key, r.value]));
    await this.redis.setJson('settings:public', map, CACHE_TTL.LONG);
    return map;
  }

  listSettings() { return this.repo.listSettings(); }
  upsertSetting(data: Record<string, unknown>) {
    return this.repo.upsertSetting(data as never);
  }

  async getFeatureFlags() {
    const cached = await this.redis.getJson('feature-flags');
    if (cached) return cached;
    const flags = await this.repo.listFlags();
    await this.redis.setJson('feature-flags', flags, CACHE_TTL.MEDIUM);
    return flags;
  }

  upsertFlag(data: Record<string, unknown>) {
    return this.repo.upsertFlag(data as never);
  }
}`);

w('settings/settings.controller.ts', `import { Body, Controller, Get, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AdminOnly, Public, RequirePermissions } from '../../common/decorators';
import { SettingsService } from './settings.service';

@ApiTags('settings')
@Controller()
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Public() @Get('settings/public') publicSettings() { return this.settings.getPublicSettings(); }
  @Public() @Get('feature-flags') flags() { return this.settings.getFeatureFlags(); }

  @ApiBearerAuth() @AdminOnly() @RequirePermissions('settings:read') @Get('admin/settings') list() { return this.settings.listSettings(); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('settings:write') @Post('admin/settings') upsert(@Body() body: Record<string, unknown>) { return this.settings.upsertSetting(body); }
  @ApiBearerAuth() @AdminOnly() @RequirePermissions('settings:write') @Post('admin/feature-flags') upsertFlag(@Body() body: Record<string, unknown>) { return this.settings.upsertFlag(body); }
}`);

w('settings/settings.module.ts', `import { Module } from '@nestjs/common';
import { SettingsController } from './settings.controller';
import { SettingsRepository } from './settings.repository';
import { SettingsService } from './settings.service';
@Module({ controllers: [SettingsController], providers: [SettingsService, SettingsRepository] })
export class SettingsModule {}`);

// WEBHOOKS
w('webhooks/webhooks.controller.ts', `import { Body, Controller, Headers, Post, Req } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators';
import { PaymentsService } from '../payments/payments.service';
import { ShippingService } from '../shipping/shipping.service';
import type { RawBodyRequest } from '@nestjs/common';
import type { Request } from 'express';

@ApiTags('webhooks')
@Public()
@Controller('webhooks')
export class WebhooksController {
  constructor(
    private readonly payments: PaymentsService,
    private readonly shipping: ShippingService,
  ) {}

  @Post('cashfree')
  cashfree(@Req() req: RawBodyRequest<Request>, @Body() body: Record<string, unknown>, @Headers('x-webhook-signature') signature: string) {
    const rawBody = req.rawBody?.toString() ?? JSON.stringify(body);
    return this.payments.handleWebhook(body, signature ?? '', rawBody);
  }

  @Post('shiprocket')
  shiprocket(@Body() body: Record<string, unknown>) {
    return this.shipping.handleWebhook(body);
  }
}`);

w('webhooks/webhooks.module.ts', `import { Module } from '@nestjs/common';
import { WebhooksController } from './webhooks.controller';
import { PaymentsModule } from '../payments/payments.module';
import { ShippingModule } from '../shipping/shipping.module';
@Module({ imports: [PaymentsModule, ShippingModule], controllers: [WebhooksController] })
export class WebhooksModule {}`);

// MAIN & APP MODULE
w('main.ts', `import { NestFactory, Reflector } from '@nestjs/core';
import { ValidationPipe, VersioningType } from '@nestjs/common';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { ApiResponseInterceptor } from './common/interceptors/api-response.interceptor';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { AdminAuthGuard } from './common/guards/admin-auth.guard';
import { AppConfigService } from './config/config.service';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { rawBody: true });
  const config = app.get(AppConfigService);
  const reflector = app.get(Reflector);

  app.use(helmet());
  app.enableCors({ origin: config.corsOrigins, credentials: true });
  app.setGlobalPrefix('v1');
  app.enableVersioning({ type: VersioningType.URI });

  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true, forbidNonWhitelisted: true }));
  app.useGlobalInterceptors(new ApiResponseInterceptor());
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalGuards(new JwtAuthGuard(reflector), new AdminAuthGuard(app.get(require('@nestjs/jwt').JwtService), config, reflector));

  const swagger = new DocumentBuilder()
    .setTitle('Toy E-Commerce API')
    .setDescription('REST API for toy e-commerce platform')
    .setVersion('1.0')
    .addBearerAuth()
    .build();
  SwaggerModule.setup('v1/docs', app, SwaggerModule.createDocument(app, swagger));

  await app.listen(config.apiPort);
  console.log(\`API running on \${config.apiUrl}/v1\`);
}
bootstrap();
`, src);

w('app.module.ts', `import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AppConfigModule } from './config/config.module';
import { DatabaseModule } from './database/database.module';
import { RedisModule } from './redis/redis.module';
import { QueueModule } from './queue/queue.module';
import { HealthModule } from './modules/health/health.module';
import { AuthModule } from './modules/auth/auth.module';
import { AdminAuthModule } from './modules/admin-auth/admin-auth.module';
import { RbacModule } from './modules/rbac/rbac.module';
import { UsersModule } from './modules/users/users.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { CartModule } from './modules/cart/cart.module';
import { WishlistModule } from './modules/wishlist/wishlist.module';
import { PricingModule } from './modules/pricing/pricing.module';
import { OrdersModule } from './modules/orders/orders.module';
import { PaymentsModule } from './modules/payments/payments.module';
import { ShippingModule } from './modules/shipping/shipping.module';
import { MediaModule } from './modules/media/media.module';
import { SearchModule } from './modules/search/search.module';
import { ReviewsModule } from './modules/reviews/reviews.module';
import { CmsModule } from './modules/cms/cms.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { SupportModule } from './modules/support/support.module';
import { SeoModule } from './modules/seo/seo.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';
import { AuditModule } from './modules/audit/audit.module';
import { SettingsModule } from './modules/settings/settings.module';
import { WebhooksModule } from './modules/webhooks/webhooks.module';
import { PermissionsGuard } from './common/guards/permissions.guard';

@Module({
  imports: [
    ThrottlerModule.forRoot([{ ttl: 60000, limit: 100 }]),
    AppConfigModule,
    DatabaseModule,
    RedisModule,
    QueueModule,
    HealthModule,
    AuthModule,
    AdminAuthModule,
    RbacModule,
    UsersModule,
    CatalogModule,
    InventoryModule,
    CartModule,
    WishlistModule,
    PricingModule,
    OrdersModule,
    PaymentsModule,
    ShippingModule,
    MediaModule,
    SearchModule,
    ReviewsModule,
    CmsModule,
    NotificationsModule,
    SupportModule,
    SeoModule,
    AnalyticsModule,
    AuditModule,
    SettingsModule,
    WebhooksModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
  ],
})
export class AppModule {}
`, src);

console.log('Part8:', created.length);
console.log(created.join('\\n'));
