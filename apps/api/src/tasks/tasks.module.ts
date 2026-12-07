import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { DatabaseModule } from '../database/database.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ProjectsModule } from '../projects/projects.module';
import { Activity, ActivitySchema } from './schemas/activity.schema';
import { Attachment, AttachmentSchema } from './schemas/attachment.schema';
import { Comment, CommentSchema } from './schemas/comment.schema';
import { Task, TaskSchema } from './schemas/task.schema';
import { TaskAttachmentsService } from './task-attachments.service';
import { TaskCommentsService } from './task-comments.service';
import { TaskKpiService } from './task-kpi.service';
import { TaskCalendarService } from './task-calendar.service';
import { TaskWorkflowService } from './task-workflow.service';
import { TasksController } from './tasks.controller';
import { FilesController } from './files.controller';
import { FilesService } from './files.service';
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
      { name: Comment.name, schema: CommentSchema },
    ]),
  ],
  controllers: [TasksController, FilesController],
  providers: [TasksService, TaskWorkflowService, TaskAttachmentsService, TaskCommentsService, TaskKpiService, TaskCalendarService, FilesService],
  exports: [TaskKpiService],
})
export class TasksModule {}
