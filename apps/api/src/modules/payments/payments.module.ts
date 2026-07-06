import { Module } from '@nestjs/common';
import { PaymentsController } from './payments.controller';
import { PaymentsRepository } from './payments.repository';
import { PaymentsService } from './payments.service';
import { OrdersModule } from '../orders/orders.module';
@Module({ imports: [OrdersModule], controllers: [PaymentsController], providers: [PaymentsService, PaymentsRepository], exports: [PaymentsService] })
export class PaymentsModule {}
