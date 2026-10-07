import { Module, forwardRef } from '@nestjs/common';
import { ShippingController, FulfillmentAdminController } from './shipping.controller';
import { ShippingRepository } from './shipping.repository';
import { ShippingService } from './shipping.service';
import { ShiprocketClient } from './shiprocket.client';
import { ShiprocketPickupLocationService } from './pickup-location.service';
import { WarehouseAllocationService } from '../fulfillment/allocation/warehouse-allocation.service';
import { PackingService } from '../fulfillment/packing/packing.service';
import { OrdersModule } from '../orders/orders.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { MarketingModule } from '../marketing/marketing.module';
import { AnalyticsModule } from '../analytics/analytics.module';

@Module({
  imports: [
    forwardRef(() => OrdersModule),
    forwardRef(() => NotificationsModule),
    forwardRef(() => MarketingModule),
    forwardRef(() => AnalyticsModule),
  ],
  controllers: [ShippingController, FulfillmentAdminController],
  providers: [
    ShippingService,
    ShiprocketClient,
    ShiprocketPickupLocationService,
    ShippingRepository,
    WarehouseAllocationService,
    PackingService,
  ],
  exports: [
    ShippingService,
    ShiprocketClient,
    ShiprocketPickupLocationService,
    ShippingRepository,
    WarehouseAllocationService,
    PackingService,
  ],
})
export class ShippingModule {}
