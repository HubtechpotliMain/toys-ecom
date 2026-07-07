import { Module, forwardRef } from '@nestjs/common';
import { ReturnsController, RefundsController } from './returns.controller';
import { ReturnsRepository } from './returns.repository';
import { ReturnsService } from './returns.service';
import { OrdersModule } from '../orders/orders.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { SettingsModule } from '../settings/settings.module';

@Module({
  imports: [forwardRef(() => OrdersModule), NotificationsModule, SettingsModule],
  controllers: [ReturnsController, RefundsController],
  providers: [ReturnsService, ReturnsRepository],
  exports: [ReturnsService, ReturnsRepository],
})
export class ReturnsModule {}
