import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Action, CommentVisibility, ErrorCode } from '@qcc/shared';
import { Model, Types } from 'mongoose';
import { richTextToPlain } from '../common/utils/rich-text';
import { Actor } from '../common/interfaces/actor.interface';
import { PolicyService } from '../common/policy/policy.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ProjectDocument } from '../projects/schemas/project.schema';
import { ProjectsService } from '../projects/projects.service';
import { CreateCommentDto } from './dto/comment.dto';
import { Activity } from './schemas/activity.schema';
import { Comment, CommentDocument } from './schemas/comment.schema';
import { Task, TaskDocument } from './schemas/task.schema';

/** Bình luận qua lại trong task (nội bộ). Xoá = ẩn nội dung, giữ bản ghi. */
@Injectable()
export class TaskCommentsService {
  constructor(
    @InjectModel(Comment.name) private readonly comments: Model<Comment>,
    @InjectModel(Task.name) private readonly tasks: Model<Task>,
    @InjectModel(Activity.name) private readonly activities: Model<Activity>,
    private readonly policy: PolicyService,
    private readonly projectsService: ProjectsService,
    private readonly notifications: NotificationsService,
  ) {}

  async list(actor: Actor, taskId: string) {
    const { task, project } = await this.load(actor, taskId);
    this.policy.assertCan(actor, Action.TasksRead, this.projectsService.resource(project));
    const rows = await this.comments
      .find({ workspaceId: task.workspaceId, taskId: task._id, visibility: CommentVisibility.Internal })
      .sort({ createdAt: 1 })
      .populate('authorId', 'name avatar')
      .lean()
      .exec();
    return rows.map((row) => this.present(row as unknown as PopulatedComment));
  }

  async create(actor: Actor, taskId: string, dto: CreateCommentDto) {
    const { task, project } = await this.load(actor, taskId);
    this.policy.assertCan(actor, Action.TasksCommentCreate, this.projectsService.resource(project));
    const comment = await this.comments.create({
      workspaceId: task.workspaceId,
      ...(task.clientId ? { clientId: task.clientId } : {}),
      projectId: task.projectId,
      taskId: task._id,
      authorId: new Types.ObjectId(actor.userId),
      body: dto.body,
      visibility: CommentVisibility.Internal,
    });
    await this.tasks.updateOne({ _id: task._id }, { $inc: { commentCount: 1 } }).exec();
    await this.log(actor, task, 'task.commented', { commentId: comment._id.toString() });
    await this.notify(actor, task, project, dto.body);
    const populated = await this.comments.findById(comment._id).populate('authorId', 'name avatar').lean().exec();
    return this.present(populated as unknown as PopulatedComment);
  }

  /** Xoá bình luận: người viết hoặc Admin; chỉ ẩn nội dung */
  async remove(actor: Actor, taskId: string, commentId: string) {
    const { task, project } = await this.load(actor, taskId);
    if (!Types.ObjectId.isValid(commentId)) throw new NotFoundException(ErrorCode.NotFound);
    const comment = await this.comments
      .findOne({ _id: new Types.ObjectId(commentId), workspaceId: task.workspaceId, taskId: task._id, deletedAt: { $exists: false } })
      .exec();
    if (!comment) throw new NotFoundException(ErrorCode.NotFound);
    this.policy.assertCan(actor, Action.TasksCommentDelete, {
      ...this.projectsService.resource(project),
      createdBy: comment.authorId.toString(),
    });
    comment.deletedAt = new Date();
    await comment.save();
    await this.tasks.updateOne({ _id: task._id, commentCount: { $gt: 0 } }, { $inc: { commentCount: -1 } }).exec();
    await this.log(actor, task, 'task.comment_deleted', { commentId });
    return { success: true };
  }

  /** Báo người làm, người phối hợp, người duyệt (hoặc Leader nếu chưa chọn) và người đã bình luận trước; trừ người viết */
  private async notify(actor: Actor, task: TaskDocument, project: ProjectDocument, body: string) {
    const previous = await this.comments.distinct('authorId', { workspaceId: task.workspaceId, taskId: task._id });
    const recipients = [
      task.ownerId,
      ...task.collaboratorIds,
      ...(task.reviewerId ? [task.reviewerId] : project.leaderIds),
      ...(previous as Types.ObjectId[]),
    ];
    // Bình luận là HTML → thông báo dùng chữ thuần
    const plain = richTextToPlain(body).replace(/\n+/g, ' ');
    const preview = plain.length > 120 ? `${plain.slice(0, 117)}…` : plain;
    await this.notifications.createForUsers(
      actor,
      recipients,
      { taskId: task._id, projectId: task.projectId },
      'task.commented',
      `Bình luận mới · ${task.title}`,
      preview,
    );
  }

  private present(row: PopulatedComment) {
    // populate thành công → object có name; không thì chỉ là ObjectId
    const author = row.authorId instanceof Types.ObjectId ? null : (row.authorId as { _id: Types.ObjectId; name: string } | null);
    return {
      _id: row._id.toString(),
      taskId: row.taskId.toString(),
      authorId: author ? author._id.toString() : String(row.authorId),
      authorName: author?.name ?? 'Thành viên',
      // Bình luận đã xoá: không trả nội dung
      body: row.deletedAt ? '' : row.body,
      deleted: Boolean(row.deletedAt),
      createdAt: row.createdAt,
    };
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

type PopulatedComment = Omit<CommentDocument, 'authorId'> & {
  _id: Types.ObjectId;
  taskId: Types.ObjectId;
  authorId: { _id: Types.ObjectId; name: string } | Types.ObjectId;
  body: string;
  deletedAt?: Date;
  createdAt: Date;
};
