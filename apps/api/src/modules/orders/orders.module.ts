import { Module, forwardRef } from '@nestjs/common';
import { OrdersController, OrdersAdminController } from './orders.controller';
import { OrdersRepository } from './orders.repository';
import { OrdersService } from './orders.service';
import { OrderEngineService } from './order-engine/order-engine.service';
import { OmsAnalyticsService } from './oms-analytics/oms-analytics.service';
import { CartModule } from '../cart/cart.module';
import { PricingModule } from '../pricing/pricing.module';
import { InventoryModule } from '../inventory/inventory.module';
import { InvoicesModule } from '../invoices/invoices.module';
import { ShippingModule } from '../shipping/shipping.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ReturnsModule } from '../returns/returns.module';

@Module({
  imports: [
    forwardRef(() => CartModule),
    forwardRef(() => PricingModule),
    InventoryModule,
    forwardRef(() => InvoicesModule),
    forwardRef(() => ShippingModule),
    forwardRef(() => NotificationsModule),
    forwardRef(() => ReturnsModule),
  ],
  controllers: [OrdersController, OrdersAdminController],
  providers: [OrdersService, OrdersRepository, OrderEngineService, OmsAnalyticsService],
  exports: [OrdersService, OrdersRepository, OrderEngineService, OmsAnalyticsService],
})
export class OrdersModule {}
