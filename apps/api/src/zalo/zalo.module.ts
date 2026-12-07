import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Project, ProjectSchema } from '../projects/schemas/project.schema';
import { Member, MemberSchema } from '../members/schemas/member.schema';
import { Notification, NotificationSchema } from '../tasks/schemas/notification.schema';
import { User, UserSchema } from '../users/schemas/user.schema';
import { ZaloDelivery, ZaloDeliverySchema } from './schemas/zalo-delivery.schema';
import { ZaloLink, ZaloLinkCode, ZaloLinkCodeSchema, ZaloLinkSchema } from './schemas/zalo-link.schema';
import { ZaloBotClient } from './zalo-bot.client';
import { ZaloController } from './zalo.controller';
import { ZaloService } from './zalo.service';
import { ZaloPollerService } from './zalo-poller.service';

/** Zalo Bot: không phụ thuộc module nghiệp vụ khác (tránh vòng lặp) – Notifications/Tasks gọi vào ZaloService */
@Module({
  imports: [
    MongooseModule.forFeature([
      { name: ZaloLink.name, schema: ZaloLinkSchema },
      { name: ZaloLinkCode.name, schema: ZaloLinkCodeSchema },
      { name: Project.name, schema: ProjectSchema },
      { name: User.name, schema: UserSchema },
      { name: ZaloDelivery.name, schema: ZaloDeliverySchema },
      { name: Notification.name, schema: NotificationSchema },
      { name: Member.name, schema: MemberSchema },
    ]),
  ],
  controllers: [ZaloController],
  providers: [ZaloBotClient, ZaloService, ZaloPollerService],
  exports: [ZaloService],
})
export class ZaloModule {}
