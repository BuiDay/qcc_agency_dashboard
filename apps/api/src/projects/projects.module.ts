import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { DatabaseModule } from '../database/database.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { Member, MemberSchema } from '../members/schemas/member.schema';
import { Task, TaskSchema } from '../tasks/schemas/task.schema';
import { Activity, ActivitySchema } from '../tasks/schemas/activity.schema';
import { ProjectCycle, ProjectCycleSchema } from './schemas/project-cycle.schema';
import { Project, ProjectSchema } from './schemas/project.schema';
import { ProjectsController } from './projects.controller';
import { ProjectsService } from './projects.service';
import { ProjectCyclesService } from './project-cycles.service';
import { ProjectAttachmentsService } from './project-attachments.service';
import { Attachment, AttachmentSchema } from '../tasks/schemas/attachment.schema';

@Module({
  imports: [
    DatabaseModule,
    NotificationsModule,
    MongooseModule.forFeature([
      { name: Project.name, schema: ProjectSchema },
      { name: ProjectCycle.name, schema: ProjectCycleSchema },
      { name: Task.name, schema: TaskSchema },
      { name: Activity.name, schema: ActivitySchema },
      { name: Member.name, schema: MemberSchema },
      { name: Attachment.name, schema: AttachmentSchema },
    ]),
  ],
  controllers: [ProjectsController],
  providers: [ProjectsService, ProjectCyclesService, ProjectAttachmentsService],
  exports: [ProjectsService, ProjectCyclesService],
})
export class ProjectsModule {}
