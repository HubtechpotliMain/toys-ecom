import { Module, forwardRef } from '@nestjs/common';
import { PaymentsController } from './payments.controller';
import { PaymentsRepository } from './payments.repository';
import { PaymentsService } from './payments.service';
import { OrdersModule } from '../orders/orders.module';
import { CheckoutModule } from '../checkout/checkout.module';
import { SecurityModule } from '../security/security.module';

@Module({
  imports: [forwardRef(() => OrdersModule), forwardRef(() => CheckoutModule), forwardRef(() => SecurityModule)],
  controllers: [PaymentsController],
  providers: [PaymentsService, PaymentsRepository],
  exports: [PaymentsService, PaymentsRepository],
})
export class PaymentsModule {}
