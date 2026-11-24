import { ForbiddenException } from '@nestjs/common';
import { WorkspaceRole } from '@qcc/shared';
import { Model } from 'mongoose';
import { Actor } from '../src/common/interfaces/actor.interface';
import { Member } from '../src/members/schemas/member.schema';
import { MembersService } from '../src/members/members.service';
import { UsersService } from '../src/users/users.service';

describe('MembersService self-protection', () => {
  const actor: Actor = {
    userId: '507f1f77bcf86cd799439011',
    memberId: '507f191e810c19729de860ea',
    workspaceId: '507f1f77bcf86cd799439012',
    role: WorkspaceRole.Admin,
  };

  it.each([
    ['deactivate', { active: false }],
    ['demote', { role: WorkspaceRole.Designer }],
  ])('prevents an admin from using their own account to %s', async (_case, dto) => {
    const members = {} as Model<Member>;
    const users = {} as UsersService;
    const service = new MembersService(members, users);

    await expect(
      service.update(actor, actor.memberId, dto),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('updates account profile globally while keeping workspace role updates scoped', async () => {
    const profileQuery = {
      select: jest.fn().mockReturnThis(),
      lean: jest.fn().mockResolvedValue({ userId: '507f1f77bcf86cd799439013' }),
    };
    const resultQuery = {
      populate: jest.fn().mockReturnThis(),
      select: jest.fn().mockReturnThis(),
      lean: jest.fn().mockResolvedValue({ _id: 'member-id' }),
    };
    const members = {
      findOne: jest.fn()
        .mockReturnValueOnce(profileQuery)
        .mockReturnValueOnce(resultQuery),
      findOneAndUpdate: jest.fn().mockReturnValue(resultQuery),
    } as unknown as Model<Member>;
    const users = {
      updateProfile: jest.fn().mockResolvedValue({ _id: 'user-id' }),
    } as unknown as UsersService;
    const service = new MembersService(members, users);

    await service.update(actor, '507f191e810c19729de860eb', {
      name: 'Updated name',
      email: 'UPDATED@example.com',
      role: WorkspaceRole.Leader,
    });

    expect(members.findOne).toHaveBeenNthCalledWith(1, {
      _id: '507f191e810c19729de860eb',
      workspaceId: actor.workspaceId,
    });
    expect(users.updateProfile).toHaveBeenCalledWith(
      '507f1f77bcf86cd799439013',
      {
        name: 'Updated name',
        email: 'UPDATED@example.com',
        password: undefined,
      },
    );
    expect(members.findOneAndUpdate).toHaveBeenCalledWith(
      {
        _id: '507f191e810c19729de860eb',
        workspaceId: actor.workspaceId,
      },
      { $set: { role: WorkspaceRole.Leader } },
      { new: true, runValidators: true },
    );
  });
});
