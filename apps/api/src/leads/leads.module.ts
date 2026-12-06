import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { DatabaseModule } from '../database/database.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { LeadsController } from './leads.controller';
import { LeadsService } from './leads.service';
import { PublicBriefsController } from './public-briefs.controller';
import { Lead, LeadSchema } from './schemas/lead.schema';

@Module({
  imports: [DatabaseModule, NotificationsModule, MongooseModule.forFeature([{ name: Lead.name, schema: LeadSchema }])],
  controllers: [PublicBriefsController, LeadsController],
  providers: [LeadsService],
})
export class LeadsModule {}
