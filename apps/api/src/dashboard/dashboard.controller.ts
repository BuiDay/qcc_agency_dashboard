import { Controller, Get, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { Action } from '@qcc/shared';
import { CurrentActor } from '../common/decorators/current-actor.decorator';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { PermissionGuard } from '../common/guards/permission.guard';
import { Actor } from '../common/interfaces/actor.interface';
import { DashboardService } from './dashboard.service';
import { InboxService } from './inbox.service';

@ApiTags('dashboard')
@ApiCookieAuth('qcc_access')
@Controller('dashboard')
@UseGuards(PermissionGuard)
export class DashboardController {
  constructor(
    private readonly dashboard: DashboardService,
    private readonly inbox: InboxService,
  ) {}

  /** "Cần bạn xử lý": việc chờ chính người dùng duyệt / xác nhận (mọi nhân sự nội bộ) */
  @Get('inbox')
  @RequirePermission(Action.TasksRead)
  inboxList(@CurrentActor() actor: Actor) {
    return this.inbox.list(actor);
  }

  /** Số liệu trang Tổng quan (chỉ Admin) */
  @Get('overview')
  @RequirePermission(Action.DashboardRead)
  overview(@CurrentActor() actor: Actor) {
    return this.dashboard.overview(actor);
  }
}
