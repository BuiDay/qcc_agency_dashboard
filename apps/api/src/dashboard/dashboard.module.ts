import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { DatabaseModule } from '../database/database.module';
import { ProjectCycle, ProjectCycleSchema } from '../projects/schemas/project-cycle.schema';
import { Project, ProjectSchema } from '../projects/schemas/project.schema';
import { Task, TaskSchema } from '../tasks/schemas/task.schema';
import { TasksModule } from '../tasks/tasks.module';
import { DashboardController } from './dashboard.controller';
import { DashboardService } from './dashboard.service';
import { Lead, LeadSchema } from '../leads/schemas/lead.schema';
import { InboxService } from './inbox.service';

@Module({
  imports: [
    DatabaseModule,
    TasksModule,
    MongooseModule.forFeature([
      { name: Task.name, schema: TaskSchema },
      { name: Project.name, schema: ProjectSchema },
      { name: ProjectCycle.name, schema: ProjectCycleSchema },
      { name: Lead.name, schema: LeadSchema },
    ]),
  ],
  controllers: [DashboardController],
  providers: [DashboardService, InboxService],
})
export class DashboardModule {}
