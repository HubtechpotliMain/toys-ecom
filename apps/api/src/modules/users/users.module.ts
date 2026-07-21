import { Module, forwardRef } from '@nestjs/common';
import { AdminCustomersController, UsersController } from './users.controller';
import { UsersRepository } from './users.repository';
import { UsersService } from './users.service';
import { OrdersModule } from '../orders/orders.module';
import { WishlistModule } from '../wishlist/wishlist.module';
import { LoyaltyModule } from '../loyalty/loyalty.module';
import { ReturnsModule } from '../returns/returns.module';
import { SupportModule } from '../support/support.module';

@Module({
  imports: [
    forwardRef(() => OrdersModule),
    forwardRef(() => WishlistModule),
    LoyaltyModule,
    forwardRef(() => ReturnsModule),
    SupportModule,
  ],
  controllers: [UsersController, AdminCustomersController],
  providers: [UsersService, UsersRepository],
  exports: [UsersService, UsersRepository],
})
export class UsersModule {}
