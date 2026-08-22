import { Module, forwardRef } from '@nestjs/common';
import { PaymentsController } from './payments.controller';
import { PaymentsRepository } from './payments.repository';
import { PaymentsService } from './payments.service';
import { OrdersModule } from '../orders/orders.module';
import { CheckoutModule } from '../checkout/checkout.module';
import { SecurityModule } from '../security/security.module';
import { CartModule } from '../cart/cart.module';
import { ReturnsModule } from '../returns/returns.module';

@Module({
  imports: [
    forwardRef(() => OrdersModule),
    forwardRef(() => CheckoutModule),
    forwardRef(() => SecurityModule),
    forwardRef(() => CartModule),
    // For RefundEngineService — PaymentsService.refund() delegates to it so
    // there is a single source of truth for "how much has been refunded"
    // (the `refunds` table). Two independent refund code paths previously
    // let an admin fully refund an order via each endpoint in turn, since
    // this module's own refund() never recorded into `refunds` and so
    // RefundEngineService's already-refunded check couldn't see it.
    forwardRef(() => ReturnsModule),
  ],
  controllers: [PaymentsController],
  providers: [PaymentsService, PaymentsRepository],
  exports: [PaymentsService, PaymentsRepository],
})
export class PaymentsModule {}
