import { Types } from 'mongoose';
import { Actor } from '../src/common/interfaces/actor.interface';
import { Notification } from '../src/tasks/schemas/notification.schema';
import { NotificationsService } from '../src/notifications/notifications.service';
import { Model } from 'mongoose';

describe('NotificationsService', () => {
  const actor: Actor = {
    userId: '507f1f77bcf86cd799439011',
    memberId: '507f191e810c19729de860ea',
    workspaceId: '507f1f77bcf86cd799439012',
    role: 'admin' as Actor['role'],
  };

  it('creates one project notification per distinct recipient, excluding the actor', async () => {
    const insertMany = jest.fn().mockResolvedValue([]);
    const service = new NotificationsService({
      insertMany,
    } as unknown as Model<Notification>);
    const projectId = new Types.ObjectId();
    const recipientId = new Types.ObjectId();

    await service.createForUsers(
      actor,
      [
        new Types.ObjectId(actor.userId),
        recipientId,
        new Types.ObjectId(recipientId),
      ],
      { projectId },
      'project.updated',
      'Dự án đã được cập nhật',
      'Thông tin dự án vừa thay đổi.',
    );

    expect(insertMany).toHaveBeenCalledTimes(1);
    expect(insertMany.mock.calls[0][0]).toHaveLength(1);
    expect(insertMany.mock.calls[0][0][0]).toMatchObject({
      workspaceId: new Types.ObjectId(actor.workspaceId),
      userId: recipientId,
      projectId,
      type: 'project.updated',
    });
  });

  it('does not insert an empty batch when the actor is the only recipient', async () => {
    const insertMany = jest.fn();
    const service = new NotificationsService({
      insertMany,
    } as unknown as Model<Notification>);

    await expect(
      service.createForUsers(
        actor,
        [new Types.ObjectId(actor.userId)],
        { projectId: new Types.ObjectId() },
        'project.updated',
        'Dự án đã được cập nhật',
        'Thông tin dự án vừa thay đổi.',
      ),
    ).resolves.toEqual([]);
    expect(insertMany).not.toHaveBeenCalled();
  });
});
