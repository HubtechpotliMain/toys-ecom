import { Module, forwardRef } from '@nestjs/common';
import {
  ReturnsController,
  RefundsController,
  ReturnsAdminController,
  RefundsAdminController,
} from './returns.controller';
import { ReturnsRepository } from './returns.repository';
import { ReturnsService } from './returns.service';
import { RefundEngineService } from './refund-engine.service';
import { OrdersModule } from '../orders/orders.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { SettingsModule } from '../settings/settings.module';
import { WmsModule } from '../wms/wms.module';
import { ShippingModule } from '../shipping/shipping.module';
import { PaymentsModule } from '../payments/payments.module';
import { InvoicesModule } from '../invoices/invoices.module';
import { AppConfigModule } from '../../config/config.module';
import { AnalyticsModule } from '../analytics/analytics.module';
import { MediaModule } from '../media/media.module';

@Module({
  imports: [
    forwardRef(() => OrdersModule),
    NotificationsModule,
    SettingsModule,
    WmsModule,
    forwardRef(() => ShippingModule),
    forwardRef(() => PaymentsModule),
    forwardRef(() => InvoicesModule),
    AppConfigModule,
    forwardRef(() => AnalyticsModule),
    MediaModule,
  ],
  controllers: [
    ReturnsController,
    RefundsController,
    ReturnsAdminController,
    RefundsAdminController,
  ],
  providers: [ReturnsService, ReturnsRepository, RefundEngineService],
  exports: [ReturnsService, ReturnsRepository, RefundEngineService],
})
export class ReturnsModule {}
