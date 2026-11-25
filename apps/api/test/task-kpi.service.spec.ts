import { AcceptanceStatus, DueDateChangeSource, DueDateChangeStatus, WorkspaceRole } from '@qcc/shared';
import { Model, Types } from 'mongoose';
import { Member } from '../src/members/schemas/member.schema';
import { ProjectsService } from '../src/projects/projects.service';
import { Activity } from '../src/tasks/schemas/activity.schema';
import { Task } from '../src/tasks/schemas/task.schema';
import { TaskKpiService } from '../src/tasks/task-kpi.service';

const query = (value: unknown) => {
  const chain = { select: () => chain, populate: () => chain, lean: () => chain, exec: () => Promise.resolve(value) };
  return chain;
};

describe('TaskKpiService.monthly', () => {
  const workspaceId = new Types.ObjectId();
  const projectId = new Types.ObjectId();
  const adminId = new Types.ObjectId();
  const staffId = new Types.ObjectId();
  const vn = (iso: string) => new Date(`${iso}+07:00`);

  beforeAll(() => jest.useFakeTimers().setSystemTime(vn('2026-11-20T10:00:00')));
  afterAll(() => jest.useRealTimers());

  it('đúng hạn / trễ / đang trễ / chưa tới hạn; dời có duyệt không tính trễ; đếm báo bận', async () => {
    const base = { projectId, ownerId: { _id: staffId, name: 'Hà' }, dueDateHistory: [] as unknown[] };
    const tasks = [
      // Nộp cùng ngày deadline (muộn trong ngày) → đúng hạn
      { ...base, _id: new Types.ObjectId(), title: 'A', dueDate: vn('2026-11-05T12:00:00'), deliveredAt: vn('2026-11-05T22:00:00') },
      // Nộp sau hạn → trễ
      { ...base, _id: new Types.ObjectId(), title: 'B', dueDate: vn('2026-11-06T12:00:00'), deliveredAt: vn('2026-11-08T09:00:00') },
      // Chưa nộp, đã qua hạn → đang trễ
      { ...base, _id: new Types.ObjectId(), title: 'C', dueDate: vn('2026-11-10T12:00:00') },
      // Chưa tới hạn
      { ...base, _id: new Types.ObjectId(), title: 'D', dueDate: vn('2026-11-28T12:00:00') },
      // Xin dời được duyệt (deadline đã đổi sang 15) và nộp ngày 14 → đúng hạn, excused 1; 1 lần bị từ chối
      {
        ...base, _id: new Types.ObjectId(), title: 'E', dueDate: vn('2026-11-15T12:00:00'), deliveredAt: vn('2026-11-14T12:00:00'),
        dueDateHistory: [
          { requestedBy: staffId, status: DueDateChangeStatus.Rejected, source: DueDateChangeSource.Reschedule },
          { requestedBy: staffId, status: DueDateChangeStatus.Approved, source: DueDateChangeSource.Reschedule },
          { requestedBy: adminId, status: DueDateChangeStatus.Approved, source: DueDateChangeSource.Edit },
        ],
      },
      // Báo bận, đã qua hạn → không tính trễ
      { ...base, _id: new Types.ObjectId(), title: 'F', dueDate: vn('2026-11-09T12:00:00'), acceptance: { status: AcceptanceStatus.Declined } },
      // Leader đã duyệt nhưng chờ giám sát: deadline chưa đổi → vẫn đang trễ, chưa tính "dời được duyệt"
      {
        ...base, _id: new Types.ObjectId(), title: 'G', dueDate: vn('2026-11-12T12:00:00'),
        dueDateHistory: [{ requestedBy: staffId, status: DueDateChangeStatus.LeaderApproved, source: DueDateChangeSource.Reschedule }],
      },
    ];
    const service = new TaskKpiService(
      { find: jest.fn().mockReturnValue(query(tasks)) } as unknown as Model<Task>,
      { find: jest.fn().mockReturnValue(query([{ actorId: staffId }, { actorId: staffId }])) } as unknown as Model<Activity>,
      { find: jest.fn().mockReturnValue(query([{ userId: { _id: staffId, name: 'Phạm Thu Hà' }, role: WorkspaceRole.Designer }])) } as unknown as Model<Member>,
      { list: jest.fn().mockResolvedValue([{ _id: projectId, leaderIds: [] }]) } as unknown as ProjectsService,
    );

    const result = await service.monthly(
      { userId: adminId.toString(), memberId: 'm', workspaceId: workspaceId.toString(), role: WorkspaceRole.Admin },
      '2026-11',
    );

    expect(result.month).toBe('2026-11');
    expect(result.rows).toHaveLength(1);
    expect(result.rows[0]).toEqual(expect.objectContaining({
      name: 'Phạm Thu Hà', role: WorkspaceRole.Designer,
      assigned: 7, onTime: 2, late: 1, lateOpen: 2, notDue: 2, excused: 1, rejected: 1, declined: 2, onTimeRate: 40,
    }));
    expect(result.rows[0].lateTasks.map((task) => task.title)).toEqual(['B', 'C', 'G']);
  });
});
