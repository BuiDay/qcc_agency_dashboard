import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { DatabaseModule } from '../database/database.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ProjectCycle, ProjectCycleSchema } from '../projects/schemas/project-cycle.schema';
import { Project, ProjectSchema } from '../projects/schemas/project.schema';
import { Task, TaskSchema } from '../tasks/schemas/task.schema';
import { ReminderLog, ReminderLogSchema } from './reminder-log.schema';
import { RemindersService } from './reminders.service';

/** Nhắc việc tự động theo lịch (cron) – gửi qua thông báo web + Zalo */
@Module({
  imports: [
    DatabaseModule,
    NotificationsModule,
    MongooseModule.forFeature([
      { name: Task.name, schema: TaskSchema },
      { name: Project.name, schema: ProjectSchema },
      { name: ProjectCycle.name, schema: ProjectCycleSchema },
      { name: ReminderLog.name, schema: ReminderLogSchema },
    ]),
  ],
  providers: [RemindersService],
})
export class RemindersModule {}
