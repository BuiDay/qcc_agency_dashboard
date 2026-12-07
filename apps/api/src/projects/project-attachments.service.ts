import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Action, AttachmentKind, detectAttachmentProvider, ErrorCode, MAX_TASK_ATTACHMENTS } from '@qcc/shared';
import { Model, Types } from 'mongoose';
import { Actor } from '../common/interfaces/actor.interface';
import { PolicyService } from '../common/policy/policy.service';
import { CreateAttachmentDto } from '../tasks/dto/attachment.dto';
import { Activity } from '../tasks/schemas/activity.schema';
import { Attachment } from '../tasks/schemas/attachment.schema';
import { PROVIDER_NAMES } from '../tasks/task-attachments.service';
import { ProjectDocument } from './schemas/project.schema';
import { ProjectsService } from './projects.service';

/** Link tài liệu của dự án (brand guideline, brief tổng, thư mục Drive…): mọi người xem, Leader/Admin thêm & gỡ */
@Injectable()
export class ProjectAttachmentsService {
  constructor(
    @InjectModel(Attachment.name) private readonly attachments: Model<Attachment>,
    @InjectModel(Activity.name) private readonly activities: Model<Activity>,
    private readonly policy: PolicyService,
    private readonly projectsService: ProjectsService,
  ) {}

  async list(actor: Actor, projectId: string) {
    const project = await this.projectsService.get(actor, projectId);
    return this.attachments.find(this.scope(project)).sort({ createdAt: 1 }).lean().exec();
  }

  async add(actor: Actor, projectId: string, dto: CreateAttachmentDto) {
    const project = await this.projectsService.findActive(actor, projectId);
    this.policy.assertCan(actor, Action.ProjectsAttachmentsManage, this.projectsService.resource(project));
    if ((await this.attachments.countDocuments(this.scope(project))) >= MAX_TASK_ATTACHMENTS) {
      throw new BadRequestException(ErrorCode.ValidationFailed, `Mỗi dự án tối đa ${MAX_TASK_ATTACHMENTS} link.`);
    }
    const provider = detectAttachmentProvider(dto.url);
    const attachment = await this.attachments.create({
      workspaceId: project.workspaceId,
      projectId: project._id,
      kind: AttachmentKind.Link,
      provider,
      url: dto.url,
      name: dto.name || PROVIDER_NAMES[provider],
      createdBy: new Types.ObjectId(actor.userId),
    });
    await this.log(actor, project, 'project.attachment_added', { attachmentId: attachment._id.toString(), name: attachment.name, url: attachment.url });
    return attachment;
  }

  async remove(actor: Actor, projectId: string, attachmentId: string) {
    const project = await this.projectsService.findActive(actor, projectId);
    this.policy.assertCan(actor, Action.ProjectsAttachmentsManage, this.projectsService.resource(project));
    if (!Types.ObjectId.isValid(attachmentId)) throw new NotFoundException(ErrorCode.NotFound);
    const attachment = await this.attachments.findOne({ ...this.scope(project), _id: new Types.ObjectId(attachmentId) }).exec();
    if (!attachment) throw new NotFoundException(ErrorCode.NotFound);
    await attachment.deleteOne();
    await this.log(actor, project, 'project.attachment_removed', { attachmentId, name: attachment.name, url: attachment.url });
    return { success: true };
  }

  /** Chỉ link cấp dự án (không thuộc task) */
  private scope(project: ProjectDocument) {
    // Ảnh chèn trong mô tả task lúc tạo (inline) cũng nằm ở cấp dự án → loại ra
    return { workspaceId: project.workspaceId, projectId: project._id, taskId: { $exists: false }, inline: { $ne: true } };
  }

  private log(actor: Actor, project: ProjectDocument, type: string, data: Record<string, unknown>) {
    return this.activities.create({
      workspaceId: project.workspaceId,
      projectId: project._id,
      actorId: new Types.ObjectId(actor.userId),
      type,
      data,
    });
  }
}
