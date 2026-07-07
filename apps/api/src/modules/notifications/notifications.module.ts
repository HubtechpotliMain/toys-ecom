import { Module } from '@nestjs/common';
import { NotificationsController } from './notifications.controller';
import { NotificationsRepository } from './notifications.repository';
import { NotificationsService } from './notifications.service';
import { NotificationDispatchService } from './notification-dispatch.service';
import { OrderNotificationService } from './order-notification.service';
import { OrdersModule } from '../orders/orders.module';
import { AppConfigModule } from '../../config/config.module';

@Module({
  imports: [OrdersModule, AppConfigModule],
  controllers: [NotificationsController],
  providers: [
    NotificationsService,
    NotificationsRepository,
    NotificationDispatchService,
    OrderNotificationService,
  ],
  exports: [NotificationsService, NotificationDispatchService, OrderNotificationService],
})
export class NotificationsModule {}
