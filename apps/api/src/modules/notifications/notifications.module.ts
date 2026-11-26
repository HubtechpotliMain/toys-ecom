import { Module, forwardRef } from '@nestjs/common';
import { AdminNotificationsController, NotificationsController } from './notifications.controller';
import { NotificationsRepository } from './notifications.repository';
import { NotificationsService } from './notifications.service';
import { NotificationDispatchService } from './notification-dispatch.service';
import { OrderNotificationService } from './order-notification.service';
import { EmailQueueProcessorService } from './email-queue-processor.service';
import { DeviceTokensService } from './device-tokens.service';
import { PushSenderService } from './push-sender.service';
import { ReviewRequestService } from './review-request.service';
import { OrdersModule } from '../orders/orders.module';
import { AppConfigModule } from '../../config/config.module';

@Module({
  imports: [forwardRef(() => OrdersModule), AppConfigModule],
  controllers: [NotificationsController, AdminNotificationsController],
  providers: [
    NotificationsService,
    NotificationsRepository,
    NotificationDispatchService,
    OrderNotificationService,
    EmailQueueProcessorService,
    DeviceTokensService,
    PushSenderService,
    ReviewRequestService,
  ],
  exports: [
    NotificationsService,
    NotificationDispatchService,
    OrderNotificationService,
    DeviceTokensService,
    PushSenderService,
  ],
})
export class NotificationsModule {}
