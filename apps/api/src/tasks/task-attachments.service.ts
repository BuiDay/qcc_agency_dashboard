import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import {
  Action,
  AttachmentKind,
  AttachmentProvider,
  detectAttachmentProvider,
  ErrorCode,
  MAX_TASK_ATTACHMENTS,
} from '@qcc/shared';
import { Model, Types } from 'mongoose';
import { Actor } from '../common/interfaces/actor.interface';
import { PolicyService } from '../common/policy/policy.service';
import { ProjectCyclesService } from '../projects/project-cycles.service';
import { ProjectDocument } from '../projects/schemas/project.schema';
import { ProjectsService } from '../projects/projects.service';
import { CreateAttachmentDto } from './dto/attachment.dto';
import { Activity } from './schemas/activity.schema';
import { Attachment } from './schemas/attachment.schema';
import { Task, TaskDocument } from './schemas/task.schema';

/** Đính kèm hiện trong danh sách: link, hoặc tệp đã tải xong và không phải ảnh chèn trong nội dung */
export const VISIBLE_ATTACHMENT = {
  inline: { $ne: true },
  $or: [{ kind: { $ne: AttachmentKind.File } }, { uploadedAt: { $exists: true } }],
};

/** Tên mặc định theo nguồn link */
export const PROVIDER_NAMES: Record<AttachmentProvider, string> = {
  [AttachmentProvider.GoogleDrive]: 'Google Drive',
  [AttachmentProvider.GoogleDocs]: 'Google Docs',
  [AttachmentProvider.GoogleSheets]: 'Google Sheets',
  [AttachmentProvider.GoogleSlides]: 'Google Slides',
  [AttachmentProvider.GoogleForms]: 'Google Forms',
  [AttachmentProvider.Figma]: 'Figma',
  [AttachmentProvider.Canva]: 'Canva',
  [AttachmentProvider.Other]: 'Liên kết',
};

/** Đính kèm link vào task: xem, thêm, gỡ (ghi activity log) */
@Injectable()
export class TaskAttachmentsService {
  constructor(
    @InjectModel(Attachment.name) private readonly attachments: Model<Attachment>,
    @InjectModel(Task.name) private readonly tasks: Model<Task>,
    @InjectModel(Activity.name) private readonly activities: Model<Activity>,
    private readonly policy: PolicyService,
    private readonly projectsService: ProjectsService,
    private readonly projectCycles: ProjectCyclesService,
  ) {}

  async list(actor: Actor, taskId: string) {
    const { task, project } = await this.load(actor, taskId);
    this.policy.assertCan(actor, Action.TasksRead, this.projectsService.resource(project));
    return this.attachments
      .find({ workspaceId: task.workspaceId, taskId: task._id, ...VISIBLE_ATTACHMENT })
      .sort({ createdAt: 1 })
      .lean()
      .exec();
  }

  async add(actor: Actor, taskId: string, dto: CreateAttachmentDto) {
    const { task, project } = await this.load(actor, taskId);
    this.policy.assertCan(actor, Action.TasksAttachmentsAdd, this.resource(task, project));
    await this.projectCycles.assertTaskCycleActive(actor.workspaceId, task.projectId, task.cycleId);
    const count = await this.attachments.countDocuments({ workspaceId: task.workspaceId, taskId: task._id, ...VISIBLE_ATTACHMENT });
    if (count >= MAX_TASK_ATTACHMENTS) {
      throw new BadRequestException(ErrorCode.ValidationFailed, `Mỗi task tối đa ${MAX_TASK_ATTACHMENTS} link.`);
    }
    const provider = detectAttachmentProvider(dto.url);
    const attachment = await this.attachments.create({
      workspaceId: task.workspaceId,
      ...(task.clientId ? { clientId: task.clientId } : {}),
      projectId: task.projectId,
      taskId: task._id,
      kind: AttachmentKind.Link,
      provider,
      url: dto.url,
      name: dto.name || PROVIDER_NAMES[provider],
      createdBy: new Types.ObjectId(actor.userId),
    });
    await this.tasks.updateOne({ _id: task._id }, { $inc: { attachmentCount: 1 } }).exec();
    await this.log(actor, task, 'task.attachment_added', { attachmentId: attachment._id.toString(), name: attachment.name, url: attachment.url });
    return attachment;
  }

  /** Gỡ link: người đã thêm, Leader dự án hoặc Admin */
  async remove(actor: Actor, taskId: string, attachmentId: string) {
    const { task, project } = await this.load(actor, taskId);
    if (!Types.ObjectId.isValid(attachmentId)) throw new NotFoundException(ErrorCode.NotFound);
    const attachment = await this.attachments
      .findOne({ _id: new Types.ObjectId(attachmentId), workspaceId: task.workspaceId, taskId: task._id })
      .exec();
    if (!attachment) throw new NotFoundException(ErrorCode.NotFound);
    this.policy.assertCan(actor, Action.TasksAttachmentsRemove, {
      ...this.resource(task, project),
      createdBy: attachment.createdBy.toString(),
    });
    await this.projectCycles.assertTaskCycleActive(actor.workspaceId, task.projectId, task.cycleId);
    await attachment.deleteOne();
    await this.tasks.updateOne({ _id: task._id, attachmentCount: { $gt: 0 } }, { $inc: { attachmentCount: -1 } }).exec();
    // Lịch sử vẫn giữ tên + link đã gỡ
    await this.log(actor, task, 'task.attachment_removed', { attachmentId, name: attachment.name, url: attachment.url });
    return { success: true };
  }

  private async load(actor: Actor, taskId: string): Promise<{ task: TaskDocument; project: ProjectDocument }> {
    if (!Types.ObjectId.isValid(taskId)) throw new NotFoundException(ErrorCode.NotFound);
    const task = await this.tasks
      .findOne({ _id: new Types.ObjectId(taskId), workspaceId: new Types.ObjectId(actor.workspaceId), archived: { $ne: true } })
      .exec();
    if (!task) throw new NotFoundException(ErrorCode.NotFound);
    const project = await this.projectsService.findActive(actor, task.projectId.toString());
    return { task, project };
  }

  private resource(task: TaskDocument, project: ProjectDocument) {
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
