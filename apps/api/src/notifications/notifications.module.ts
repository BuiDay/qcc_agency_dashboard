import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Notification, NotificationSchema } from '../tasks/schemas/notification.schema';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { ZaloModule } from '../zalo/zalo.module';

@Module({
  imports: [
    ZaloModule,
    MongooseModule.forFeature([
      { name: Notification.name, schema: NotificationSchema },
    ]),
  ],
  controllers: [NotificationsController],
  providers: [NotificationsService],
  // Xuất kèm ZaloModule để Tasks/Projects gửi tin nhóm Zalo mà không import thêm
  exports: [NotificationsService, ZaloModule],
})
export class NotificationsModule {}
