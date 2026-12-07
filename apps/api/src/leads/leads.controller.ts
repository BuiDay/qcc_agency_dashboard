import { Body, Controller, Get, Param, Patch, Post, Query, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { Action } from '@qcc/shared';
import { CurrentActor } from '../common/decorators/current-actor.decorator';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { PermissionGuard } from '../common/guards/permission.guard';
import { Actor } from '../common/interfaces/actor.interface';
import { CreateLeadNoteDto, ListLeadsQueryDto, UpdateLeadDto } from './dto/lead-admin.dto';
import { LeadsService } from './leads.service';

/** Khách hàng tiềm năng (brief từ landing page) – chỉ Admin */
@ApiTags('leads')
@ApiCookieAuth('qcc_access')
@Controller('leads')
@UseGuards(PermissionGuard)
export class LeadsController {
  constructor(private readonly leads: LeadsService) {}

  @Get()
  @RequirePermission(Action.LeadsManage)
  list(@CurrentActor() actor: Actor, @Query() query: ListLeadsQueryDto) {
    return this.leads.list(actor, query);
  }

  @Get(':id')
  @RequirePermission(Action.LeadsManage)
  get(@CurrentActor() actor: Actor, @Param('id') id: string) {
    return this.leads.get(actor, id);
  }

  @Patch(':id')
  @RequirePermission(Action.LeadsManage)
  update(@CurrentActor() actor: Actor, @Param('id') id: string, @Body() dto: UpdateLeadDto) {
    return this.leads.update(actor, id, dto);
  }

  @Post(':id/notes')
  @RequirePermission(Action.LeadsManage)
  addNote(@CurrentActor() actor: Actor, @Param('id') id: string, @Body() dto: CreateLeadNoteDto) {
    return this.leads.addNote(actor, id, dto);
  }
}
