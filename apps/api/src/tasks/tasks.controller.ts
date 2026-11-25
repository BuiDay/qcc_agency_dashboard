import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { Action } from '@qcc/shared';
import { CurrentActor } from '../common/decorators/current-actor.decorator';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { PermissionGuard } from '../common/guards/permission.guard';
import { Actor } from '../common/interfaces/actor.interface';
import { CreateTaskDto } from './dto/create-task.dto';
import { ListTasksQueryDto } from './dto/list-tasks-query.dto';
import { MoveTaskDto } from './dto/move-task.dto';
import {
  DeclineTaskDto,
  RescheduleTaskDto,
  ReviewRescheduleDto,
  MarkAiredDto,
  ReviewTaskDto,
  SubmitTaskDto,
} from './dto/task-action.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { TasksService } from './tasks.service';
import { TaskAttachmentsService } from './task-attachments.service';
import { TaskCommentsService } from './task-comments.service';
import { TaskKpiService } from './task-kpi.service';
import { TaskCalendarService } from './task-calendar.service';
import { CalendarQueryDto } from './dto/calendar-query.dto';
import { CreateCommentDto } from './dto/comment.dto';
import { CreateAttachmentDto } from './dto/attachment.dto';

@ApiTags('tasks')
@ApiCookieAuth('qcc_access')
@Controller('tasks')
@UseGuards(PermissionGuard)
export class TasksController {
  constructor(
    private readonly tasks: TasksService,
    private readonly attachments: TaskAttachmentsService,
    private readonly comments: TaskCommentsService,
    private readonly kpi: TaskKpiService,
    private readonly calendar: TaskCalendarService,
  ) {}

  /** Bình luận của task (cũ → mới) */
  @Get(':id/comments')
  @RequirePermission(Action.TasksRead)
  listComments(@CurrentActor() actor: Actor, @Param('id') id: string) {
    return this.comments.list(actor, id);
  }

  /** Viết bình luận: mọi nhân sự đọc được task */
  @Post(':id/comments')
  @RequirePermission(Action.TasksCommentCreate)
  addComment(@CurrentActor() actor: Actor, @Param('id') id: string, @Body() dto: CreateCommentDto) {
    return this.comments.create(actor, id, dto);
  }

  /** Xoá bình luận (ẩn nội dung): người viết hoặc Admin */
  @Delete(':id/comments/:commentId')
  @RequirePermission(Action.TasksCommentDelete)
  removeComment(@CurrentActor() actor: Actor, @Param('id') id: string, @Param('commentId') commentId: string) {
    return this.comments.remove(actor, id, commentId);
  }

  /** Danh sách link đính kèm của task */
  @Get(':id/attachments')
  @RequirePermission(Action.TasksRead)
  listAttachments(@CurrentActor() actor: Actor, @Param('id') id: string) {
    return this.attachments.list(actor, id);
  }

  /** Thêm link (Google Drive/Docs/Sheets…): Leader, người phụ trách, người phối hợp */
  @Post(':id/attachments')
  @RequirePermission(Action.TasksAttachmentsAdd)
  addAttachment(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Body() dto: CreateAttachmentDto,
  ) {
    return this.attachments.add(actor, id, dto);
  }

  /** Gỡ link: người đã thêm, Leader hoặc Admin */
  @Delete(':id/attachments/:attachmentId')
  @RequirePermission(Action.TasksAttachmentsRemove)
  removeAttachment(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Param('attachmentId') attachmentId: string,
  ) {
    return this.attachments.remove(actor, id, attachmentId);
  }

  /** Lịch tổng mọi dự án: hạn công việc + giờ air trong khoảng from–to */
  @Get('calendar')
  @RequirePermission(Action.CalendarRead)
  calendarEvents(@CurrentActor() actor: Actor, @Query() query: CalendarQueryDto) {
    return this.calendar.list(actor, query);
  }

  /** KPI đúng hạn theo người trong tháng (?month=YYYY-MM, mặc định tháng này) */
  @Get('workload/kpi')
  @RequirePermission(Action.WorkloadRead)
  workloadKpi(@CurrentActor() actor: Actor, @Query('month') month?: string) {
    return this.kpi.monthly(actor, month || undefined);
  }

  @Get('workload')
  @RequirePermission(Action.WorkloadRead)
  workload(@CurrentActor() actor: Actor) {
    return this.tasks.workload(actor);
  }

  @Post()
  @RequirePermission(Action.TasksCreate)
  create(@CurrentActor() actor: Actor, @Body() dto: CreateTaskDto) {
    return this.tasks.create(actor, dto);
  }

  @Get()
  @RequirePermission(Action.TasksRead)
  list(@CurrentActor() actor: Actor, @Query() query: ListTasksQueryDto) {
    return this.tasks.list(actor, query);
  }

  @Get(':id')
  @RequirePermission(Action.TasksRead)
  get(@CurrentActor() actor: Actor, @Param('id') id: string) {
    return this.tasks.get(actor, id);
  }

  @Patch(':id')
  @RequirePermission(Action.TasksUpdate)
  update(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Body() dto: UpdateTaskDto,
  ) {
    return this.tasks.update(actor, id, dto);
  }

  @Post(':id/archive')
  @RequirePermission(Action.TasksArchive)
  archive(@CurrentActor() actor: Actor, @Param('id') id: string) {
    return this.tasks.archive(actor, id);
  }

  @Post(':id/accept')
  @RequirePermission(Action.TasksAccept)
  accept(@CurrentActor() actor: Actor, @Param('id') id: string) {
    return this.tasks.accept(actor, id);
  }

  @Post(':id/decline')
  @RequirePermission(Action.TasksDecline)
  decline(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Body() dto: DeclineTaskDto,
  ) {
    return this.tasks.decline(actor, id, dto.reason);
  }

  @Post(':id/reschedule')
  @RequirePermission(Action.TasksReschedule)
  reschedule(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Body() dto: RescheduleTaskDto,
  ) {
    return this.tasks.reschedule(actor, id, dto);
  }

  @Post(':id/reschedule-requests/:requestId/review')
  @RequirePermission(Action.TasksRescheduleReview)
  reviewReschedule(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Param('requestId') requestId: string,
    @Body() dto: ReviewRescheduleDto,
  ) {
    return this.tasks.reviewReschedule(actor, id, requestId, dto);
  }

  /** Xác nhận đã air / huỷ xác nhận (đếm KPI đợt) */
  @Post(':id/aired')
  @RequirePermission(Action.TasksMarkAired)
  markAired(@CurrentActor() actor: Actor, @Param('id') id: string, @Body() dto: MarkAiredDto) {
    return this.tasks.markAired(actor, id, dto);
  }

  @Post(':id/submit')
  @RequirePermission(Action.TasksSubmit)
  submit(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Body() dto: SubmitTaskDto,
  ) {
    return this.tasks.submit(actor, id, dto.note);
  }

  @Post(':id/review')
  @RequirePermission(Action.TasksReview)
  review(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Body() dto: ReviewTaskDto,
  ) {
    return this.tasks.review(actor, id, dto);
  }

  @Post(':id/client-review')
  @RequirePermission(Action.TasksClientReview)
  clientReview(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Body() dto: ReviewTaskDto,
  ) {
    return this.tasks.clientReview(actor, id, dto);
  }

  @Post(':id/move')
  @RequirePermission(Action.TasksMove)
  move(
    @CurrentActor() actor: Actor,
    @Param('id') id: string,
    @Body() dto: MoveTaskDto,
  ) {
    return this.tasks.move(actor, id, dto);
  }
}
