import { Module } from '@nestjs/common';
import { WebhooksController } from './webhooks.controller';
import { PaymentsModule } from '../payments/payments.module';
import { ShippingModule } from '../shipping/shipping.module';
@Module({ imports: [PaymentsModule, ShippingModule], controllers: [WebhooksController] })
export class WebhooksModule {}
