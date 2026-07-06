import { Module } from '@nestjs/common';
import { OrdersController, OrdersAdminController } from './orders.controller';
import { OrdersRepository } from './orders.repository';
import { OrdersService } from './orders.service';
import { CartModule } from '../cart/cart.module';
import { PricingModule } from '../pricing/pricing.module';
import { InventoryModule } from '../inventory/inventory.module';
@Module({ imports: [CartModule, PricingModule, InventoryModule], controllers: [OrdersController, OrdersAdminController], providers: [OrdersService, OrdersRepository], exports: [OrdersService, OrdersRepository] })
export class OrdersModule {}
