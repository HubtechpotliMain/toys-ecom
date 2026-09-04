import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ThrottlerModule } from '@nestjs/throttler';
import { AppConfigModule } from './config/config.module';
import { DatabaseModule } from './database/database.module';
import { RedisModule, RedisService } from './redis/redis.module';
import { QueueModule } from './queue/queue.module';
import { HealthModule } from './modules/health/health.module';
import { AuthModule } from './modules/auth/auth.module';
import { AdminAuthModule } from './modules/admin-auth/admin-auth.module';
import { RbacModule } from './modules/rbac/rbac.module';
import { SessionModule } from './modules/session/session.module';
import { UsersModule } from './modules/users/users.module';
import { CatalogModule } from './modules/catalog/catalog.module';
import { InventoryModule } from './modules/inventory/inventory.module';
import { CartModule } from './modules/cart/cart.module';
import { WishlistModule } from './modules/wishlist/wishlist.module';
import { PricingModule } from './modules/pricing/pricing.module';
import { OrdersModule } from './modules/orders/orders.module';
import { CheckoutModule } from './modules/checkout/checkout.module';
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
import { DiscoveryModule } from './modules/discovery/discovery.module';
import { ProductQaModule } from './modules/product-qa/product-qa.module';
import { LoyaltyModule } from './modules/loyalty/loyalty.module';
import { ReturnsModule } from './modules/returns/returns.module';
import { RecommendationsModule } from './modules/recommendations/recommendations.module';
import { PlmModule } from './modules/plm/plm.module';
import { PimModule } from './modules/pim/pim.module';
import { AiModule } from './modules/ai/ai.module';
import { WmsModule } from './modules/wms/wms.module';
import { MarketingModule } from './modules/marketing/marketing.module';
import { CxModule } from './modules/cx/cx.module';
import { PerformanceModule } from './modules/performance/performance.module';
import { SecurityModule } from './modules/security/security.module';
import { QualityModule } from './modules/quality/quality.module';
import { OpsModule } from './modules/ops/ops.module';
import { PerformanceMetricsInterceptor } from './common/interceptors/performance-metrics.interceptor';
import { RequestLoggingInterceptor } from './common/interceptors/request-logging.interceptor';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { PermissionsGuard } from './common/guards/permissions.guard';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { AdminAuthGuard } from './common/guards/admin-auth.guard';
import { StepUpGuard } from './common/guards/step-up.guard';
import { CsrfGuard } from './common/guards/csrf.guard';
import { CustomerPermissionsGuard } from './common/guards/customer-permissions.guard';
import { DbRateLimitGuard } from './common/guards/db-rate-limit.guard';
import { AppThrottlerGuard } from './common/guards/app-throttler.guard';
import { RedisThrottlerStorage } from './common/guards/redis-throttler-storage';
import { SignedRequestGuard } from './common/guards/signed-request.guard';
import { AppConfigService } from './config/config.service';
import { RequestTimeoutInterceptor } from './common/interceptors/request-timeout.interceptor';

@Module({
  imports: [
    ThrottlerModule.forRootAsync({
      // Counted in Redis, not per process: with the default in-process storage
      // the configured limit was really the limit per replica, so the ceiling
      // rose every time the service scaled out.
      imports: [RedisModule],
      inject: [AppConfigService, RedisService],
      useFactory: (config: AppConfigService, redis: RedisService) => ({
        throttlers: [{ ttl: config.throttleTtlMs, limit: config.throttleLimit }],
        storage: new RedisThrottlerStorage(redis),
      }),
    }),
    AppConfigModule,
    DatabaseModule,
    RedisModule,
    QueueModule,
    HealthModule,
    AuthModule,
    AdminAuthModule,
    RbacModule,
    SessionModule,
    UsersModule,
    CatalogModule,
    DiscoveryModule,
    ProductQaModule,
    InventoryModule,
    CartModule,
    WishlistModule,
    PricingModule,
    OrdersModule,
    CheckoutModule,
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
    LoyaltyModule,
    ReturnsModule,
    RecommendationsModule,
    PlmModule,
    PimModule,
    AiModule,
    WmsModule,
    MarketingModule,
    CxModule,
    PerformanceModule,
    SecurityModule,
    QualityModule,
    OpsModule,
  ],
  providers: [
    { provide: APP_GUARD, useClass: AppThrottlerGuard },
    { provide: APP_GUARD, useClass: DbRateLimitGuard },
    { provide: APP_GUARD, useClass: SignedRequestGuard },
    { provide: APP_GUARD, useClass: CsrfGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: AdminAuthGuard },
    { provide: APP_GUARD, useClass: PermissionsGuard },
    // Runs after PermissionsGuard: a caller must hold the permission AND have
    // re-authenticated recently. Order matters — a 403 for the missing
    // permission is more useful than a step-up prompt they could not satisfy.
    { provide: APP_GUARD, useClass: StepUpGuard },
    { provide: APP_GUARD, useClass: CustomerPermissionsGuard },
    { provide: APP_INTERCEPTOR, useClass: RequestLoggingInterceptor },
    { provide: APP_INTERCEPTOR, useClass: PerformanceMetricsInterceptor },
    { provide: APP_INTERCEPTOR, useClass: RequestTimeoutInterceptor },
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
  ],
})
export class AppModule {}
