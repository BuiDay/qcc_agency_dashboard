import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ErrorCode } from '@qcc/shared';
import { Model, Types } from 'mongoose';
import { Actor } from '../common/interfaces/actor.interface';
import { Notification } from '../tasks/schemas/notification.schema';

@Injectable()
export class NotificationsService {
  constructor(
    @InjectModel(Notification.name)
    private readonly notifications: Model<Notification>,
  ) {}

  list(actor: Actor) {
    return this.notifications
      .find({
        workspaceId: new Types.ObjectId(actor.workspaceId),
        userId: new Types.ObjectId(actor.userId),
      })
      .sort({ createdAt: -1 })
      .limit(100)
      .lean()
      .exec();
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
  ) {
    const recipients = [
      ...new Set(
        userIds
          .map((userId) => userId.toString())
          .filter((userId) => userId !== actor.userId),
      ),
    ];
    if (!recipients.length) return [];
    return this.notifications.insertMany(
      recipients.map((userId) => ({
        workspaceId: new Types.ObjectId(actor.workspaceId),
        userId: new Types.ObjectId(userId),
        ...resource,
        type,
        title,
        body,
      })),
    );
  }
}
