import { Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { Action } from '@qcc/shared';
import { CurrentActor } from '../common/decorators/current-actor.decorator';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { PermissionGuard } from '../common/guards/permission.guard';
import { Actor } from '../common/interfaces/actor.interface';
import { NotificationsService } from './notifications.service';

@ApiTags('notifications')
@ApiCookieAuth('qcc_access')
@Controller('notifications')
@UseGuards(PermissionGuard)
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  @RequirePermission(Action.NotificationsRead)
  list(@CurrentActor() actor: Actor) {
    return this.notifications.list(actor);
  }

  @Post(':id/read')
  @RequirePermission(Action.NotificationsUpdate)
  markRead(@CurrentActor() actor: Actor, @Param('id') id: string) {
    return this.notifications.markRead(actor, id);
  }

  @Post('read-all')
  @RequirePermission(Action.NotificationsUpdate)
  markAllRead(@CurrentActor() actor: Actor) {
    return this.notifications.markAllRead(actor);
  }
}
