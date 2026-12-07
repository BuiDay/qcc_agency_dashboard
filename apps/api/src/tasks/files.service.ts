import { BadRequestException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Cron } from '@nestjs/schedule';
import {
  Action,
  ALLOWED_UPLOAD_MIME_TYPES,
  AttachmentKind,
  AttachmentProvider,
  ErrorCode,
  isImageMimeType,
  MAX_TASK_ATTACHMENTS,
  MAX_UPLOAD_BYTES,
} from '@qcc/shared';
import { Model, Types } from 'mongoose';
import { Actor } from '../common/interfaces/actor.interface';
import { PolicyService } from '../common/policy/policy.service';
import { ProjectCyclesService } from '../projects/project-cycles.service';
import { ProjectDocument } from '../projects/schemas/project.schema';
import { ProjectsService } from '../projects/projects.service';
import { StorageService } from '../storage/storage.service';
import { CreateUploadDto } from './dto/upload.dto';
import { Activity } from './schemas/activity.schema';
import { Attachment, AttachmentDocument } from './schemas/attachment.schema';
import { Task, TaskDocument } from './schemas/task.schema';
import { VISIBLE_ATTACHMENT } from './task-attachments.service';

/**
 * Tệp tải lên S3 (ảnh, PDF, Office…): xin link ký → trình duyệt PUT thẳng lên S3 → xác nhận → xem qua /files/:id.
 * Dùng cho: đính kèm task, ảnh chèn trong mô tả/bình luận (inline), ảnh trong mô tả lúc tạo task (cấp dự án).
 */
@Injectable()
export class FilesService {
  private readonly logger = new Logger(FilesService.name);

  constructor(
    @InjectModel(Attachment.name) private readonly attachments: Model<Attachment>,
    @InjectModel(Task.name) private readonly tasks: Model<Task>,
    @InjectModel(Activity.name) private readonly activities: Model<Activity>,
    private readonly policy: PolicyService,
    private readonly projectsService: ProjectsService,
    private readonly projectCycles: ProjectCyclesService,
    private readonly storage: StorageService,
  ) {}

  /**
   * Tệp của task. inline (ảnh trong mô tả/bình luận): ai bình luận được là tải được;
   * đính kèm thường: như thêm link (Leader, người phụ trách, người phối hợp) và đợt phải đang chạy.
   */
  async createTaskUpload(actor: Actor, taskId: string, dto: CreateUploadDto) {
    const { task, project } = await this.loadTask(actor, taskId);
    if (dto.inline) {
      this.policy.assertCan(actor, Action.TasksCommentCreate, this.projectsService.resource(project));
    } else {
      this.policy.assertCan(actor, Action.TasksAttachmentsAdd, this.taskResource(task, project));
      await this.projectCycles.assertTaskCycleActive(actor.workspaceId, task.projectId, task.cycleId);
      const count = await this.attachments.countDocuments({ workspaceId: task.workspaceId, taskId: task._id, ...VISIBLE_ATTACHMENT });
      if (count >= MAX_TASK_ATTACHMENTS) {
        throw new BadRequestException(ErrorCode.ValidationFailed, `Mỗi task tối đa ${MAX_TASK_ATTACHMENTS} đính kèm.`);
      }
    }
    return this.createUpload(actor, project, dto, task);
  }

  /** Ảnh chèn trong mô tả khi đang TẠO task (chưa có taskId): người tạo được task trong dự án */
  async createProjectUpload(actor: Actor, projectId: string, dto: CreateUploadDto) {
    const project = await this.projectsService.findActive(actor, projectId);
    this.policy.assertCan(actor, Action.TasksCreate, this.projectsService.resource(project));
    return this.createUpload(actor, project, { ...dto, inline: true });
  }

  /** Trình duyệt báo đã PUT xong → kiểm tra trên S3, ghi nhận (đính kèm thường: tăng số đếm + activity) */
  async completeUpload(actor: Actor, attachmentId: string) {
    const attachment = await this.loadFile(actor, attachmentId);
    if (attachment.createdBy.toString() !== actor.userId) throw new NotFoundException(ErrorCode.NotFound);
    if (attachment.uploadedAt) return this.toResponse(attachment);
    const head = await this.storage.head(attachment.storageKey ?? '');
    if (!head) throw new BadRequestException(ErrorCode.UploadIncomplete);
    if (head.size > MAX_UPLOAD_BYTES) {
      await this.storage.remove(attachment.storageKey ?? '').catch(() => undefined);
      await attachment.deleteOne();
      throw new BadRequestException(ErrorCode.FileTooLarge);
    }
    attachment.uploadedAt = new Date();
    attachment.size = head.size;
    await attachment.save();
    if (attachment.taskId && !attachment.inline) {
      const task = await this.tasks.findById(attachment.taskId).exec();
      if (task) {
        await this.tasks.updateOne({ _id: task._id }, { $inc: { attachmentCount: 1 } }).exec();
        await this.log(actor, task, 'task.attachment_added', {
          attachmentId: attachment._id.toString(),
          name: attachment.name,
          kind: AttachmentKind.File,
          mimeType: attachment.mimeType,
          size: attachment.size,
        });
      }
    }
    return this.toResponse(attachment);
  }

  /** Xem/tải tệp: kiểm tra quyền xem dự án rồi trả link ký tạm của S3 (bucket private) */
  async downloadUrl(actor: Actor, attachmentId: string, forceDownload = false): Promise<string> {
    const attachment = await this.loadFile(actor, attachmentId);
    if (!attachment.uploadedAt || !attachment.storageKey) throw new NotFoundException(ErrorCode.NotFound);
    const project = await this.projectsService.get(actor, attachment.projectId.toString());
    this.policy.assertCan(actor, Action.TasksRead, this.projectsService.resource(project as ProjectDocument));
    const viewable = !forceDownload && (isImageMimeType(attachment.mimeType) || attachment.mimeType === 'application/pdf');
    return this.storage.presignDownload(attachment.storageKey, attachment.name, viewable);
  }

  /** Dọn tệp tải dở quá 24 giờ (trình duyệt tắt giữa chừng…) – 3:00 sáng mỗi ngày */
  @Cron('0 3 * * *', { timeZone: 'Asia/Ho_Chi_Minh' })
  async cleanupPending() {
    if (!this.storage.enabled) return 0;
    const stale = await this.attachments
      .find({ kind: AttachmentKind.File, uploadedAt: { $exists: false }, createdAt: { $lt: new Date(Date.now() - 24 * 3600_000) } })
      .limit(500)
      .exec();
    for (const attachment of stale) {
      if (attachment.storageKey) await this.storage.remove(attachment.storageKey).catch(() => undefined);
      await attachment.deleteOne();
    }
    if (stale.length) this.logger.log(`Đã dọn ${stale.length} tệp tải dở`);
    return stale.length;
  }

  // ---------- Hỗ trợ ----------

  private async createUpload(actor: Actor, project: ProjectDocument, dto: CreateUploadDto, task?: TaskDocument) {
    if (!this.storage.enabled) throw new BadRequestException(ErrorCode.StorageNotConfigured);
    if (dto.size > MAX_UPLOAD_BYTES) throw new BadRequestException(ErrorCode.FileTooLarge);
    if (!ALLOWED_UPLOAD_MIME_TYPES.includes(dto.mimeType)) throw new BadRequestException(ErrorCode.FileTypeNotAllowed);
    // Ảnh chèn trong nội dung phải là ảnh
    if (dto.inline && !isImageMimeType(dto.mimeType)) throw new BadRequestException(ErrorCode.FileTypeNotAllowed);
    const _id = new Types.ObjectId();
    const storageKey = this.storage.buildKey(actor.workspaceId, project._id.toString(), dto.name);
    const attachment = await this.attachments.create({
      _id,
      workspaceId: project.workspaceId,
      ...(task?.clientId ? { clientId: task.clientId } : {}),
      projectId: project._id,
      ...(task ? { taskId: task._id } : {}),
      kind: AttachmentKind.File,
      provider: AttachmentProvider.Other,
      url: `/files/${_id.toString()}`,
      name: dto.name,
      mimeType: dto.mimeType,
      size: dto.size,
      inline: Boolean(dto.inline),
      storageKey,
      createdBy: new Types.ObjectId(actor.userId),
    });
    const uploadUrl = await this.storage.presignUpload(storageKey, dto.mimeType);
    return { attachment: this.toResponse(attachment), uploadUrl };
  }

  private toResponse(attachment: AttachmentDocument) {
    const { storageKey: _key, ...rest } = attachment.toObject();
    return rest;
  }

  private async loadFile(actor: Actor, attachmentId: string): Promise<AttachmentDocument> {
    if (!Types.ObjectId.isValid(attachmentId)) throw new NotFoundException(ErrorCode.NotFound);
    const attachment = await this.attachments
      .findOne({ _id: new Types.ObjectId(attachmentId), workspaceId: new Types.ObjectId(actor.workspaceId), kind: AttachmentKind.File })
      .exec();
    if (!attachment) throw new NotFoundException(ErrorCode.NotFound);
    return attachment;
  }

  private async loadTask(actor: Actor, taskId: string): Promise<{ task: TaskDocument; project: ProjectDocument }> {
    if (!Types.ObjectId.isValid(taskId)) throw new NotFoundException(ErrorCode.NotFound);
    const task = await this.tasks
      .findOne({ _id: new Types.ObjectId(taskId), workspaceId: new Types.ObjectId(actor.workspaceId), archived: { $ne: true } })
      .exec();
    if (!task) throw new NotFoundException(ErrorCode.NotFound);
    const project = await this.projectsService.findActive(actor, task.projectId.toString());
    return { task, project };
  }

  private taskResource(task: TaskDocument, project: ProjectDocument) {
    return {
      workspaceId: task.workspaceId.toString(),
      ownerId: task.ownerId.toString(),
      collaboratorIds: task.collaboratorIds.map((id) => id.toString()),
      projectLeaderIds: project.leaderIds.map((id) => id.toString()),
    };
  }

  private log(actor: Actor, task: TaskDocument, type: string, data: Record<string, unknown>) {
    return this.activities.create({
      workspaceId: task.workspaceId,
      ...(task.clientId ? { clientId: task.clientId } : {}),
      projectId: task.projectId,
      taskId: task._id,
      actorId: new Types.ObjectId(actor.userId),
      type,
      data,
    });
  }
}
