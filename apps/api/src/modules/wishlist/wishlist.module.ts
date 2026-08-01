import { Module, forwardRef } from '@nestjs/common';
import { WishlistController } from './wishlist.controller';
import { WishlistRepository } from './wishlist.repository';
import { WishlistService } from './wishlist.service';
import { CartModule } from '../cart/cart.module';
import { CatalogModule } from '../catalog/catalog.module';
import { ProductAnalyticsModule } from '../plm/intelligence/product-analytics.module';
import { CxModule } from '../cx/cx.module';

@Module({
  imports: [
    forwardRef(() => CartModule),
    forwardRef(() => CatalogModule),
    forwardRef(() => ProductAnalyticsModule),
    forwardRef(() => CxModule),
  ],
  controllers: [WishlistController],
  providers: [WishlistService, WishlistRepository],
  exports: [WishlistService, WishlistRepository],
})
export class WishlistModule {}
