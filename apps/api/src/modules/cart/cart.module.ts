import { Module, forwardRef } from '@nestjs/common';
import { CartController } from './cart.controller';
import { CartRepository } from './cart.repository';
import { CartService } from './cart.service';
import { PricingModule } from '../pricing/pricing.module';
import { SettingsModule } from '../settings/settings.module';
import { ProductAnalyticsModule } from '../plm/intelligence/product-analytics.module';
import { MarketingModule } from '../marketing/marketing.module';
import { CxModule } from '../cx/cx.module';
import { PimModule } from '../pim/pim.module';

@Module({
  imports: [
    forwardRef(() => PricingModule),
    SettingsModule,
    forwardRef(() => ProductAnalyticsModule),
    forwardRef(() => MarketingModule),
    forwardRef(() => CxModule),
    forwardRef(() => PimModule),
  ],
  controllers: [CartController],
  providers: [CartService, CartRepository],
  exports: [CartService],
})
export class CartModule {}
