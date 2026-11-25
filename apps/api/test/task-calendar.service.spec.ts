import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { TaskType, WorkspaceRole } from '@qcc/shared';
import { Model, Types } from 'mongoose';
import { PolicyService } from '../src/common/policy/policy.service';
import { Member } from '../src/members/schemas/member.schema';
import { ProjectsService } from '../src/projects/projects.service';
import { TaskCalendarService } from '../src/tasks/task-calendar.service';
import { Task } from '../src/tasks/schemas/task.schema';
import { User } from '../src/users/schemas/user.schema';

const query = (value: unknown) => {
  const chain = { select: () => chain, sort: () => chain, lean: () => chain, exec: () => Promise.resolve(value) };
  return chain;
};

describe('TaskCalendarService.list', () => {
  const workspaceId = new Types.ObjectId();
  const projectId = new Types.ObjectId();
  const ownerId = new Types.ObjectId();
  const actor = { userId: ownerId.toString(), memberId: 'm', workspaceId: workspaceId.toString(), role: WorkspaceRole.Admin };

  function build() {
    const taskModel = { find: jest.fn().mockReturnValue(query([{ _id: new Types.ObjectId(), projectId, ownerId, title: 'Air bài Noel', taskType: TaskType.Publication }])) };
    const service = new TaskCalendarService(
      taskModel as unknown as Model<Task>,
      { find: jest.fn().mockReturnValue(query([{ userId: ownerId, role: WorkspaceRole.Designer }])) } as unknown as Model<Member>,
      { find: jest.fn().mockReturnValue(query([{ _id: ownerId, name: 'Hà' }])) } as unknown as Model<User>,
      new PolicyService(),
      { list: jest.fn().mockResolvedValue([{ _id: projectId, name: 'Cà phê Mộc' }]) } as unknown as ProjectsService,
    );
    return { service, taskModel };
  }

  it('lấy hạn công việc hoặc giờ air trong khoảng, kèm tên dự án và người phụ trách', async () => {
    const { service, taskModel } = build();
    const from = new Date('2026-11-24T00:00:00Z');
    const to = new Date('2027-01-04T00:00:00Z');
    const result = await service.list(actor, { from, to });
    expect(taskModel.find).toHaveBeenCalledWith(expect.objectContaining({
      projectId: { $in: [projectId] },
      $or: [{ dueDate: { $gte: from, $lte: to } }, { taskType: TaskType.Publication, airAt: { $gte: from, $lte: to } }],
    }));
    expect(result[0]).toEqual(expect.objectContaining({ projectName: 'Cà phê Mộc', ownerName: 'Hà', ownerRole: WorkspaceRole.Designer }));
  });

  it('từ chối khoảng ngày quá dài hoặc ngược', async () => {
    const { service } = build();
    await expect(service.list(actor, { from: new Date('2026-01-01'), to: new Date('2026-06-01') })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.list(actor, { from: new Date('2026-02-01'), to: new Date('2026-01-01') })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('chỉ Admin xem lịch tổng', async () => {
    const { service } = build();
    for (const role of [WorkspaceRole.Leader, WorkspaceRole.Designer]) {
      await expect(service.list({ ...actor, role }, { from: new Date('2026-11-01'), to: new Date('2026-11-30') })).rejects.toBeInstanceOf(ForbiddenException);
    }
  });
});
