import { Module, forwardRef } from '@nestjs/common';
import { CheckoutController } from './checkout.controller';
import { CheckoutService } from './checkout.service';
import { CartModule } from '../cart/cart.module';
import { OrdersModule } from '../orders/orders.module';
import { InventoryModule } from '../inventory/inventory.module';
import { PricingModule } from '../pricing/pricing.module';
import { ShippingModule } from '../shipping/shipping.module';
import { SettingsModule } from '../settings/settings.module';
import { InvoicesModule } from '../invoices/invoices.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { LoyaltyModule } from '../loyalty/loyalty.module';
import { ProductAnalyticsModule } from '../plm/intelligence/product-analytics.module';
import { MarketingModule } from '../marketing/marketing.module';
import { AnalyticsModule } from '../analytics/analytics.module';
import { CxModule } from '../cx/cx.module';
import { SecurityModule } from '../security/security.module';

@Module({
  imports: [
    forwardRef(() => CartModule),
    forwardRef(() => OrdersModule),
    InventoryModule,
    forwardRef(() => PricingModule),
    forwardRef(() => ShippingModule),
    SettingsModule,
    InvoicesModule,
    NotificationsModule,
    LoyaltyModule,
    ProductAnalyticsModule,
    forwardRef(() => MarketingModule),
    forwardRef(() => AnalyticsModule),
    forwardRef(() => CxModule),
    forwardRef(() => SecurityModule),
  ],
  controllers: [CheckoutController],
  providers: [CheckoutService],
  exports: [CheckoutService],
})
export class CheckoutModule {}
