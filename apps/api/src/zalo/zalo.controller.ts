import { Body, Controller, Delete, Get, Headers, HttpCode, Param, Post, UnauthorizedException, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { Action, ErrorCode } from '@qcc/shared';
import { CurrentActor } from '../common/decorators/current-actor.decorator';
import { Public } from '../common/decorators/public.decorator';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { PermissionGuard } from '../common/guards/permission.guard';
import { Actor } from '../common/interfaces/actor.interface';
import { parseZaloUpdate } from './zalo-webhook.parser';
import { ZaloService } from './zalo.service';

/** Kết nối & thông báo qua Zalo Bot */
@ApiTags('zalo')
@ApiCookieAuth('qcc_access')
@Controller('zalo')
@UseGuards(PermissionGuard)
export class ZaloController {
  constructor(private readonly zalo: ZaloService) {}

  // ----- Tài khoản cá nhân (mọi nhân sự) -----
  @Get('me')
  @RequirePermission(Action.NotificationsRead)
  me(@CurrentActor() actor: Actor) {
    return this.zalo.myStatus(actor);
  }

  /** Tạo mã 6 số – gửi mã này cho bot để kết nối */
  @Post('me/link-code')
  @RequirePermission(Action.NotificationsRead)
  createMyCode(@CurrentActor() actor: Actor) {
    return this.zalo.createUserCode(actor);
  }

  @Delete('me')
  @RequirePermission(Action.NotificationsRead)
  unlinkMe(@CurrentActor() actor: Actor) {
    return this.zalo.unlinkUser(actor);
  }

  /** Người nhận bấm link trong tin Zalo (?z=<id>) → ghi đã mở */
  @Post('deliveries/:id/opened')
  @HttpCode(200)
  @RequirePermission(Action.NotificationsRead)
  markOpened(@CurrentActor() actor: Actor, @Param('id') id: string) {
    return this.zalo.markOpened(actor, id);
  }

  /** Đã gửi Zalo cho ai / lỗi / chưa kết nối / đã mở – theo task */
  @Get('tasks/:taskId/deliveries')
  @RequirePermission(Action.TasksRead)
  taskDeliveries(@CurrentActor() actor: Actor, @Param('taskId') taskId: string) {
    return this.zalo.taskDeliveries(actor, taskId);
  }

  // ----- Nhóm Zalo của dự án (xem: ai xem được dự án; kết nối/ngắt: Leader, Admin) -----
  @Get('projects/:projectId')
  @RequirePermission(Action.ProjectsRead)
  projectStatus(@CurrentActor() actor: Actor, @Param('projectId') projectId: string) {
    return this.zalo.projectStatus(actor, projectId);
  }

  @Post('projects/:projectId/link-code')
  @RequirePermission(Action.ProjectsRead)
  createProjectCode(@CurrentActor() actor: Actor, @Param('projectId') projectId: string) {
    return this.zalo.createProjectCode(actor, projectId);
  }

  @Delete('projects/:projectId')
  @RequirePermission(Action.ProjectsRead)
  unlinkProject(@CurrentActor() actor: Actor, @Param('projectId') projectId: string) {
    return this.zalo.unlinkProject(actor, projectId);
  }

  // ----- Admin: kiểm tra bot, đăng ký webhook -----
  @Get('admin/status')
  @RequirePermission(Action.IntegrationsManage)
  adminStatus(@CurrentActor() actor: Actor) {
    return this.zalo.adminStatus(actor);
  }

  @Post('admin/webhook')
  @RequirePermission(Action.IntegrationsManage)
  setupWebhook(@CurrentActor() actor: Actor) {
    return this.zalo.setupWebhook(actor);
  }

  // ----- Webhook Zalo gọi vào (công khai, xác thực bằng header bí mật) -----
  @Public()
  @Post('webhook')
  @HttpCode(200)
  async webhook(@Headers('x-bot-api-secret-token') secret: string | undefined, @Body() body: unknown) {
    if (!this.zalo.verifyWebhookSecret(secret)) throw new UnauthorizedException(ErrorCode.Unauthorized);
    const message = parseZaloUpdate(body);
    if (message) await this.zalo.handleIncoming(message);
    return { ok: true };
  }
}
