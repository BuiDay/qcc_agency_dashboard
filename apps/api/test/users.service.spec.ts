import * as bcrypt from 'bcryptjs';
import { ConflictException } from '@nestjs/common';
import { Model } from 'mongoose';
import { Member } from '../src/members/schemas/member.schema';
import { User } from '../src/users/schemas/user.schema';
import { UsersService } from '../src/users/users.service';

describe('UsersService.updateProfile', () => {
  it('normalizes profile fields and hashes a new password', async () => {
    const user = { _id: 'user-id', name: 'Updated name' };
    const query = {
      select: jest.fn().mockReturnThis(),
      lean: jest.fn().mockResolvedValue(user),
    };
    const users = {
      findOneAndUpdate: jest.fn().mockReturnValue(query),
    } as unknown as Model<User>;
    const service = new UsersService(users, {} as Model<Member>);

    await service.updateProfile('user-id', {
      name: ' Updated name ',
      email: ' USER@example.com ',
      password: 'a secure password',
    });

    const update = (users.findOneAndUpdate as jest.Mock).mock.calls[0][1];
    expect(update.$set.name).toBe('Updated name');
    expect(update.$set.email).toBe('user@example.com');
    expect(update.$set.passwordHash).not.toBe('a secure password');
    await expect(
      bcrypt.compare('a secure password', update.$set.passwordHash),
    ).resolves.toBe(true);
    expect(update.$set).not.toHaveProperty('password');
  });

  it('reports a conflict when the email is already in use', async () => {
    const query = {
      select: jest.fn().mockReturnThis(),
      lean: jest.fn().mockRejectedValue({ code: 11000 }),
    };
    const users = {
      findOneAndUpdate: jest.fn().mockReturnValue(query),
    } as unknown as Model<User>;
    const service = new UsersService(users, {} as Model<Member>);

    await expect(
      service.updateProfile('user-id', { email: 'used@example.com' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });
});
