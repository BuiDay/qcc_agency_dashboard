import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { DatabaseModule } from '../database/database.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ProjectsModule } from '../projects/projects.module';
import { Activity, ActivitySchema } from './schemas/activity.schema';
import { Attachment, AttachmentSchema } from './schemas/attachment.schema';
import { Task, TaskSchema } from './schemas/task.schema';
import { TaskAttachmentsService } from './task-attachments.service';
import { TaskWorkflowService } from './task-workflow.service';
import { TasksController } from './tasks.controller';
import { TasksService } from './tasks.service';

@Module({
  imports: [
    DatabaseModule,
    ProjectsModule,
    NotificationsModule,
    MongooseModule.forFeature([
      { name: Task.name, schema: TaskSchema },
      { name: Activity.name, schema: ActivitySchema },
      { name: Attachment.name, schema: AttachmentSchema },
    ]),
  ],
  controllers: [TasksController],
  providers: [TasksService, TaskWorkflowService, TaskAttachmentsService],
})
export class TasksModule {}
