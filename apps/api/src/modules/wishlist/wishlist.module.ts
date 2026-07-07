import { Module } from '@nestjs/common';
import { WishlistController } from './wishlist.controller';
import { WishlistRepository } from './wishlist.repository';
import { WishlistService } from './wishlist.service';
import { CartModule } from '../cart/cart.module';
import { ProductAnalyticsModule } from '../plm/intelligence/product-analytics.module';

@Module({
  imports: [CartModule, ProductAnalyticsModule],
  controllers: [WishlistController],
  providers: [WishlistService, WishlistRepository],
  exports: [WishlistService, WishlistRepository],
})
export class WishlistModule {}
