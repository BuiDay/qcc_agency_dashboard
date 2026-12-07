import { Body, Controller, Get, Header, HttpCode, Param, Post, Query, Redirect, UseGuards } from '@nestjs/common';
import { ApiCookieAuth, ApiTags } from '@nestjs/swagger';
import { Action } from '@qcc/shared';
import { CurrentActor } from '../common/decorators/current-actor.decorator';
import { RequirePermission } from '../common/decorators/require-permission.decorator';
import { PermissionGuard } from '../common/guards/permission.guard';
import { Actor } from '../common/interfaces/actor.interface';
import { CreateUploadDto } from './dto/upload.dto';
import { FilesService } from './files.service';

/** Tệp tải lên S3: xin link tải lên, xác nhận, xem/tải về (quyền kiểm tra trong FilesService) */
@ApiTags('files')
@ApiCookieAuth('qcc_access')
@Controller()
@UseGuards(PermissionGuard)
export class FilesController {
  constructor(private readonly files: FilesService) {}

  /** Tệp của task (đính kèm, hoặc inline=true: ảnh trong mô tả/bình luận) → { attachment, uploadUrl } */
  @Post('tasks/:id/uploads')
  @RequirePermission(Action.TasksRead)
  createTaskUpload(@CurrentActor() actor: Actor, @Param('id') id: string, @Body() dto: CreateUploadDto) {
    return this.files.createTaskUpload(actor, id, dto);
  }

  /** Ảnh trong mô tả khi đang tạo task (chưa có task) */
  @Post('projects/:id/uploads')
  @RequirePermission(Action.ProjectsRead)
  createProjectUpload(@CurrentActor() actor: Actor, @Param('id') id: string, @Body() dto: CreateUploadDto) {
    return this.files.createProjectUpload(actor, id, dto);
  }

  /** Đã PUT xong lên S3 → xác nhận */
  @Post('uploads/:attachmentId/complete')
  @HttpCode(200)
  @RequirePermission(Action.TasksRead)
  complete(@CurrentActor() actor: Actor, @Param('attachmentId') attachmentId: string) {
    return this.files.completeUpload(actor, attachmentId);
  }

  /** Xem tệp (ảnh/PDF mở trên trình duyệt; ?download=1 để tải về) → chuyển hướng tới link ký tạm của S3 */
  @Get('files/:id')
  @Redirect()
  @Header('Cache-Control', 'private, max-age=600')
  async open(@CurrentActor() actor: Actor, @Param('id') id: string, @Query('download') download?: string) {
    return { url: await this.files.downloadUrl(actor, id, download === '1'), statusCode: 302 };
  }
}
