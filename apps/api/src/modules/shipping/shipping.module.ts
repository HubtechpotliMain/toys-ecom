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
import { MediaModule } from '../media/media.module';
import { SettingsModule } from '../settings/settings.module';
import { CourierController } from './courier/courier.controller';
import { CourierRepository } from './courier/courier.repository';
import { CourierSettingsService } from './courier/courier-settings.service';
import { CourierProviderRegistry } from './courier/courier-provider.registry';
import { CourierPackageService } from './courier/courier-package.service';
import { CourierRateService } from './courier/courier-rate.service';
import { CourierBookingService } from './courier/courier-booking.service';
import { CourierDocumentService } from './courier/courier-document.service';
import { CourierTrackingService } from './courier/courier-tracking.service';
import { CourierReportingService } from './courier/courier-reporting.service';
import { ShiprocketProvider } from './courier/shiprocket.provider';
import { AmazonShippingClient } from './courier/amazon/amazon-shipping.client';
import { AmazonShippingProvider } from './courier/amazon/amazon-shipping.provider';
import { InventoryModule } from '../inventory/inventory.module';
import { ManualShipmentController } from './manual/manual-shipment.controller';
import { ManualShipmentRepository } from './manual/manual-shipment.repository';
import { ManualPartnersService } from './manual/manual-partners.service';
import { ManualShippingFlag } from './manual/manual-shipping.flag';
import { ManualShipmentService } from './manual/manual-shipment.service';
import { ManualShipmentEventsService } from './manual/manual-shipment-events.service';
import { ManualShipmentEffects } from './manual/manual-shipment.effects';
import { ManualShipmentNotifierService } from './manual/manual-shipment-notifier.service';
import { ManualShipmentViewService } from './manual/manual-shipment-view.service';
import { CustomerShipmentService } from './manual/customer-shipment.service';

@Module({
  imports: [
    MediaModule,
    SettingsModule,
    InventoryModule,
    forwardRef(() => OrdersModule),
    forwardRef(() => NotificationsModule),
    forwardRef(() => MarketingModule),
    forwardRef(() => AnalyticsModule),
  ],
  controllers: [ShippingController, FulfillmentAdminController, CourierController, ManualShipmentController],
  providers: [
    // Multi-courier layer (additive; the Shiprocket providers above are unchanged).
    CourierRepository,
    CourierSettingsService,
    AmazonShippingClient,
    AmazonShippingProvider,
    ShiprocketProvider,
    CourierProviderRegistry,
    CourierPackageService,
    CourierRateService,
    CourierBookingService,
    CourierDocumentService,
    CourierTrackingService,
    CourierReportingService,
    // Manual courier shipments (booked by hand on a partner panel; not a registered provider).
    ManualShipmentRepository,
    ManualPartnersService,
    ManualShippingFlag,
    ManualShipmentService,
    ManualShipmentEventsService,
    ManualShipmentEffects,
    ManualShipmentNotifierService,
    ManualShipmentViewService,
    CustomerShipmentService,
    ShippingService,
    ShiprocketClient,
    ShiprocketPickupLocationService,
    ShippingRepository,
    WarehouseAllocationService,
    PackingService,
  ],
  exports: [
    CustomerShipmentService,
    ShippingService,
    ShiprocketClient,
    ShiprocketPickupLocationService,
    ShippingRepository,
    WarehouseAllocationService,
    PackingService,
  ],
})
export class ShippingModule {}
