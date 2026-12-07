import { Injectable, Optional, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ErrorCode } from '@qcc/shared';
import { Model, Types } from 'mongoose';
import { Actor } from '../common/interfaces/actor.interface';
import { Notification } from '../tasks/schemas/notification.schema';
import { ZaloService, ZaloTaskInfo } from '../zalo/zalo.service';

@Injectable()
export class NotificationsService {
  constructor(
    @InjectModel(Notification.name)
    private readonly notifications: Model<Notification>,
    /** Gửi thêm qua Zalo cá nhân (chỉ loại "việc cần làm"); không có/không cấu hình → bỏ qua */
    @Optional() private readonly zalo?: ZaloService,
  ) {}

  /** 100 thông báo mới nhất, kèm tên dự án / task / đợt / người thực hiện để người đọc hiểu ngữ cảnh */
  async list(actor: Actor) {
    const rows = await this.notifications
      .find({
        workspaceId: new Types.ObjectId(actor.workspaceId),
        userId: new Types.ObjectId(actor.userId),
      })
      .sort({ createdAt: -1 })
      .limit(100)
      .populate('projectId', 'name')
      .populate('taskId', 'title statusType')
      .populate('projectCycleId', 'name')
      .populate('actorId', 'name')
      .lean()
      .exec();
    type Ref = { _id: Types.ObjectId; name?: string; title?: string; statusType?: string } | Types.ObjectId | null | undefined;
    // populate được → object; không (đã xoá) → ObjectId hoặc null
    const ref = (value: Ref) => (value && !(value instanceof Types.ObjectId) ? value : null);
    const idOf = (value: Ref) => (value ? (value instanceof Types.ObjectId ? value : value._id).toString() : undefined);
    return rows.map((row) => {
      const project = ref(row.projectId as Ref);
      const task = ref(row.taskId as Ref);
      const cycle = ref(row.projectCycleId as Ref);
      const author = ref(row.actorId as Ref);
      return {
        _id: row._id.toString(),
        type: row.type,
        title: row.title,
        body: row.body,
        readAt: row.readAt,
        createdAt: (row as unknown as { createdAt: Date }).createdAt,
        projectId: idOf(row.projectId as Ref),
        projectName: project?.name,
        taskId: idOf(row.taskId as Ref),
        taskTitle: task?.title,
        taskStatusType: task?.statusType,
        projectCycleId: idOf(row.projectCycleId as Ref),
        cycleName: cycle?.name,
        actorId: idOf(row.actorId as Ref),
        actorName: author?.name,
        leadId: row.leadId?.toString(),
      };
    });
  }

  async markRead(actor: Actor, id: string) {
    if (!Types.ObjectId.isValid(id)) throw new NotFoundException(ErrorCode.NotFound);
    const updated = await this.notifications.findOneAndUpdate(
      {
        _id: new Types.ObjectId(id),
        workspaceId: new Types.ObjectId(actor.workspaceId),
        userId: new Types.ObjectId(actor.userId),
      },
      { $set: { readAt: new Date() } },
      { new: true },
    ).lean().exec();
    if (!updated) throw new NotFoundException(ErrorCode.NotFound);
    return updated;
  }

  async markAllRead(actor: Actor) {
    const result = await this.notifications.updateMany(
      {
        workspaceId: new Types.ObjectId(actor.workspaceId),
        userId: new Types.ObjectId(actor.userId),
        readAt: { $exists: false },
      },
      { $set: { readAt: new Date() } },
    );
    return { modifiedCount: result.modifiedCount };
  }

  /** Thông báo do hệ thống tạo (không có người thao tác), VD brief mới từ landing page */
  async createSystem(
    workspaceId: Types.ObjectId,
    userIds: Types.ObjectId[],
    resource: { leadId?: Types.ObjectId; taskId?: Types.ObjectId; projectId?: Types.ObjectId; projectCycleId?: Types.ObjectId },
    type: string,
    title: string,
    body: string,
  ) {
    const recipients = [...new Set(userIds.map((userId) => userId.toString()))];
    if (!recipients.length) return [];
    const rows = await this.notifications.insertMany(
      recipients.map((userId) => ({ workspaceId, userId: new Types.ObjectId(userId), ...resource, type, title, body })),
    );
    this.zalo?.notifyUsers(workspaceId, recipients.map((id) => new Types.ObjectId(id)), type, title, body, resource, undefined, this.idsByUser(rows));
    return rows;
  }

  async createForUsers(
    actor: Actor,
    userIds: Types.ObjectId[],
    resource: {
      taskId?: Types.ObjectId;
      projectId?: Types.ObjectId;
      projectCycleId?: Types.ObjectId;
    },
    type: string,
    title: string,
    body: string,
    /** Tin Zalo dạng thẻ chi tiết task (tuỳ chọn) */
    zaloTask?: ZaloTaskInfo,
  ) {
    const recipients = [
      ...new Set(
        userIds
          .map((userId) => userId.toString())
          .filter((userId) => userId !== actor.userId),
      ),
    ];
    if (!recipients.length) return [];
    const workspaceId = new Types.ObjectId(actor.workspaceId);
    const rows = await this.notifications.insertMany(
      recipients.map((userId) => ({
        workspaceId,
        userId: new Types.ObjectId(userId),
        ...resource,
        actorId: new Types.ObjectId(actor.userId),
        type,
        title,
        body,
      })),
    );
    // Lưu thông báo trước → tin Zalo biết id thông báo để mở link là đánh dấu đã đọc
    this.zalo?.notifyUsers(workspaceId, recipients.map((id) => new Types.ObjectId(id)), type, title, body, resource, zaloTask, this.idsByUser(rows));
    return rows;
  }

  private idsByUser(rows: { _id: Types.ObjectId; userId: Types.ObjectId }[]) {
    return new Map(rows.map((row) => [String(row.userId), row._id]));
  }
}
