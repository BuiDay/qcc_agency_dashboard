import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { Action } from '@qcc/shared';
import { CurrentActor } from '../common/decorators/current-actor.decorator';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { PermissionGuard } from '../common/guards/permission.guard';
import { Actor } from '../common/interfaces/actor.interface';
import { AddProjectMembersDto } from './dto/add-project-members.dto';
import { CreateProjectDto } from './dto/create-project.dto';
import { UpdateProjectDto } from './dto/update-project.dto';
import { ProjectsService } from './projects.service';
import { ProjectCyclesService } from './project-cycles.service';
import { ProjectAttachmentsService } from './project-attachments.service';
import { CreateAttachmentDto } from '../tasks/dto/attachment.dto';
import {
  ConfirmCycleKpiDto,
  CreateProjectCycleDto,
  UpdateCycleKpiTargetsDto,
} from './dto/create-project-cycle.dto';
import {
  AcceptProjectCycleDto,
  RequestCycleDelayDto,
  ReviewCycleDelayDto,
  SetCycleAcceptanceDateDto,
} from './dto/project-cycle-action.dto';

@ApiTags('projects')
@ApiCookieAuth('qcc_access')
@Controller('projects')
@UseGuards(PermissionGuard)
export class ProjectsController {
  constructor(
    private readonly projects: ProjectsService,
    private readonly cycles: ProjectCyclesService,
    private readonly attachments: ProjectAttachmentsService,
  ) {}

  /** Link tài liệu của dự án (brand guideline, brief tổng, Drive…) */
  @Get(':id/attachments')
  @RequirePermission(Action.ProjectsRead)
  listAttachments(@CurrentActor() actor: Actor, @Param('id') id: string) {
    return this.attachments.list(actor, id);
  }

  @Post(':id/attachments')
  @RequirePermission(Action.ProjectsAttachmentsManage)
  addAttachment(@CurrentActor() actor: Actor, @Param('id') id: string, @Body() dto: CreateAttachmentDto) {
    return this.attachments.add(actor, id, dto);
  }

  @Delete(':id/attachments/:attachmentId')
  @RequirePermission(Action.ProjectsAttachmentsManage)
  removeAttachment(@CurrentActor() actor: Actor, @Param('id') id: string, @Param('attachmentId') attachmentId: string) {
    return this.attachments.remove(actor, id, attachmentId);
  }

  @Post()
  @RequirePermission(Action.ProjectsCreate)
  create(@CurrentActor() actor: Actor, @Body() dto: CreateProjectDto) {
    return this.projects.create(actor, dto);
  }

  @Get()
  @RequirePermission(Action.ProjectsRead)
  list(
    @CurrentActor() actor: Actor,
    @Query('includeArchived') includeArchived?: string,
  ) {
    return this.projects.list(actor, includeArchived === 'true');
  }

  @Get(':id')
  @RequirePermission(Action.ProjectsRead)
  get(@CurrentActor() actor: Actor, @Param('id') id: string) {
    return this.projects.get(actor, id);
  }

  @Get(':id/team')
  @RequirePermission(Action.ProjectsRead)
  team(@CurrentActor() actor: Actor, @Param('id') id: string) {
    return this.projects.team(actor, id);
  }

  @Get(':id/cycles')
  @RequirePermission(Action.ProjectCyclesRead)
  cyclesList(@CurrentActor() actor: Actor, @Param('id') id: string) {
    return this.cycles.list(actor, id);
  }

  @Post(':id/cycles')
  @RequirePermission(Action.ProjectCyclesManage)
  createCycle(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Body() dto: CreateProjectCycleDto,
  ) {
    return this.cycles.create(actor, id, dto);
  }

  @Post(':id/cycles/:cycleId/delay-requests')
  @RequirePermission(Action.ProjectCyclesRequestDelay)
  requestCycleDelay(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Param('cycleId') cycleId: string,
    @Body() dto: RequestCycleDelayDto,
  ) {
    return this.cycles.requestDelay(actor, id, cycleId, dto);
  }

  @Post(':id/cycles/:cycleId/delay-requests/:requestId/approve')
  @RequirePermission(Action.ProjectCyclesReviewDelay)
  approveCycleDelay(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Param('cycleId') cycleId: string,
    @Param('requestId') requestId: string,
    @Body() dto: ReviewCycleDelayDto,
  ) {
    return this.cycles.approveDelay(
      actor,
      id,
      cycleId,
      requestId,
      dto,
      true,
    );
  }

  @Post(':id/cycles/:cycleId/delay-requests/:requestId/reject')
  @RequirePermission(Action.ProjectCyclesReviewDelay)
  rejectCycleDelay(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Param('cycleId') cycleId: string,
    @Param('requestId') requestId: string,
    @Body() dto: ReviewCycleDelayDto,
  ) {
    return this.cycles.approveDelay(
      actor,
      id,
      cycleId,
      requestId,
      dto,
      false,
    );
  }

  @Post(':id/cycles/:cycleId/delay-requests/:requestId/date')
  @RequirePermission(Action.ProjectCyclesSetAcceptanceDate)
  setCycleAcceptanceDate(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Param('cycleId') cycleId: string,
    @Param('requestId') requestId: string,
    @Body() dto: SetCycleAcceptanceDateDto,
  ) {
    return this.cycles.setAcceptanceDate(actor, id, cycleId, requestId, dto);
  }

  /** Sửa mục tiêu KPI (số post / video) của đợt đang chạy */
  @Put(':id/cycles/:cycleId/kpi-targets')
  @RequirePermission(Action.ProjectCyclesManage)
  updateCycleKpiTargets(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Param('cycleId') cycleId: string,
    @Body() dto: UpdateCycleKpiTargetsDto,
  ) {
    return this.cycles.updateKpiTargets(actor, id, cycleId, dto);
  }

  /** Người giám sát chốt KPI của đợt đã nghiệm thu */
  @Post(':id/cycles/:cycleId/kpi-confirm')
  @RequirePermission(Action.ProjectCyclesConfirmKpi)
  confirmCycleKpi(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Param('cycleId') cycleId: string,
    @Body() dto: ConfirmCycleKpiDto,
  ) {
    return this.cycles.confirmKpi(actor, id, cycleId, dto);
  }

  @Post(':id/cycles/:cycleId/accept')
  @RequirePermission(Action.ProjectCyclesManage)
  acceptCycle(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Param('cycleId') cycleId: string,
    @Body() dto: AcceptProjectCycleDto,
  ) {
    return this.cycles.accept(actor, id, cycleId, dto);
  }

  @Patch(':id')
  @RequirePermission(Action.ProjectsUpdate)
  update(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Body() dto: UpdateProjectDto,
  ) {
    return this.projects.update(actor, id, dto);
  }

  @Post(':id/members')
  @RequirePermission(Action.ProjectsManageMembers)
  addMembers(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Body() dto: AddProjectMembersDto,
  ) {
    return this.projects.addMembers(actor, id, dto);
  }

  @Get(':id/members')
  @RequirePermission(Action.ProjectsManageMembers)
  availableMembers(@CurrentActor() actor: Actor, @Param('id') id: string) {
    return this.projects.availableMembers(actor, id);
  }

  @Post(':id/archive')
  @RequirePermission(Action.ProjectsArchive)
  archive(@CurrentActor() actor: Actor, @Param('id') id: string) {
    return this.projects.archive(actor, id);
  }

  @Post(':id/restore')
  @RequirePermission(Action.ProjectsRestore)
  restore(@CurrentActor() actor: Actor, @Param('id') id: string) {
    return this.projects.restore(actor, id);
  }
}
