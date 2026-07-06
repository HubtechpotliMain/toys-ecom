import { Module } from '@nestjs/common';
import { ShippingController } from './shipping.controller';
import { ShippingRepository } from './shipping.repository';
import { ShippingService } from './shipping.service';
import { OrdersModule } from '../orders/orders.module';
@Module({ imports: [OrdersModule], controllers: [ShippingController], providers: [ShippingService, ShippingRepository], exports: [ShippingService] })
export class ShippingModule {}
