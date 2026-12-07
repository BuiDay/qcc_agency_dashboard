import { ForbiddenException } from '@nestjs/common';
import {
  AcceptanceStatus,
  CycleDelayStatus,
  DueDateChangeStatus,
  ProjectCycleStatus,
  TaskStatusType,
  WorkspaceRole,
} from '@qcc/shared';
import { Model, Types } from 'mongoose';
import { PolicyService } from '../src/common/policy/policy.service';
import { DashboardService } from '../src/dashboard/dashboard.service';
import { Member } from '../src/members/schemas/member.schema';
import { ProjectCycle } from '../src/projects/schemas/project-cycle.schema';
import { Project } from '../src/projects/schemas/project.schema';
import { TaskKpiService } from '../src/tasks/task-kpi.service';
import { Task } from '../src/tasks/schemas/task.schema';
import { User } from '../src/users/schemas/user.schema';
import { Lead } from '../src/leads/schemas/lead.schema';

const query = (value: unknown) => {
  const chain = { select: () => chain, lean: () => chain, exec: () => Promise.resolve(value) };
  return chain;
};

describe('DashboardService.overview', () => {
  const workspaceId = new Types.ObjectId();
  const adminId = new Types.ObjectId();
  const leaderId = new Types.ObjectId();
  const staffId = new Types.ObjectId();
  const projectA = new Types.ObjectId();
  const projectB = new Types.ObjectId();
  const cycleA = new Types.ObjectId();
  const vn = (iso: string) => new Date(`${iso}+07:00`);
  const admin = { userId: adminId.toString(), memberId: 'm', workspaceId: workspaceId.toString(), role: WorkspaceRole.Admin };

  beforeAll(() => jest.useFakeTimers().setSystemTime(vn('2026-11-20T10:00:00')));
  afterAll(() => jest.useRealTimers());

  function build() {
    const base = { projectId: projectA, cycleId: cycleA, ownerId: staffId, acceptance: { status: AcceptanceStatus.Accepted }, dueDateHistory: [] as unknown[] };
    const tasks = [
      { ...base, _id: new Types.ObjectId(), title: 'Trễ', statusType: TaskStatusType.InProgress, dueDate: vn('2026-11-18T12:00:00') },
      { ...base, _id: new Types.ObjectId(), title: 'Hôm nay', statusType: TaskStatusType.InProgress, dueDate: vn('2026-11-20T12:00:00'),
        dueDateHistory: [{ status: DueDateChangeStatus.LeaderApproved, newDueDate: vn('2026-11-25T12:00:00'), reason: 'x' }] },
      { ...base, _id: new Types.ObjectId(), title: 'Chờ khách', statusType: TaskStatusType.ClientReview, dueDate: vn('2026-11-30T12:00:00'), statusChangedAt: vn('2026-11-15T09:00:00') },
      { ...base, _id: new Types.ObjectId(), title: 'Báo bận', statusType: TaskStatusType.Todo, dueDate: vn('2026-11-10T12:00:00'), acceptance: { status: AcceptanceStatus.Declined, reason: 'Bận' } },
      { ...base, _id: new Types.ObjectId(), title: 'Xong', statusType: TaskStatusType.Done, dueDate: vn('2026-11-12T12:00:00') },
      // Đợt cũ (đã nghiệm thu) → không tính
      { ...base, _id: new Types.ObjectId(), cycleId: new Types.ObjectId(), title: 'Đợt cũ', statusType: TaskStatusType.InProgress, dueDate: vn('2026-10-01T12:00:00') },
    ];
    const projects = [
      { _id: projectA, name: 'Cà phê Mộc', leaderIds: [leaderId], supervisorIds: [adminId] },
      { _id: projectB, name: 'Trạm Sạc', leaderIds: [leaderId], supervisorIds: [] },
    ];
    const cycles = [{
      _id: cycleA, projectId: projectA, name: 'Tháng 11', status: ProjectCycleStatus.Active, acceptanceDueDate: vn('2026-11-30T00:00:00'),
      delayRequests: [{ reason: 'Khách chậm duyệt', requestedBy: leaderId, requestedAt: vn('2026-11-19T09:00:00'), status: CycleDelayStatus.Pending }],
    }];
    return new DashboardService(
      { find: jest.fn().mockReturnValue(query(tasks)), countDocuments: jest.fn().mockReturnValue(query(7)) } as unknown as Model<Task>,
      { find: jest.fn().mockReturnValue(query(projects)) } as unknown as Model<Project>,
      { find: jest.fn().mockReturnValue(query(cycles)) } as unknown as Model<ProjectCycle>,
      { find: jest.fn().mockReturnValue(query([{ userId: staffId, role: WorkspaceRole.Designer }])) } as unknown as Model<Member>,
      { find: jest.fn().mockReturnValue(query([{ _id: staffId, name: 'Hà' }, { _id: leaderId, name: 'Minh Anh' }])) } as unknown as Model<User>,
      new PolicyService(),
      { monthly: jest.fn().mockResolvedValue({ month: '2026-11', rows: [{ onTime: 3, late: 1, lateOpen: 0 }] }) } as unknown as TaskKpiService,
      {
        countDocuments: jest.fn((filter: { status?: string }) => ({ exec: () => Promise.resolve(filter.status ? 2 : 5) })),
        find: jest.fn().mockReturnValue({ sort: () => ({ limit: () => ({ select: () => ({ lean: () => ({ exec: () => Promise.resolve([
          { _id: new Types.ObjectId(), brand: 'Spa Hoa Sen', industry: 'Spa', name: 'Lan', phone: '09', budget: 'Dưới $1,000', package: 'A-Z', status: 'new', createdAt: vn('2026-11-19T09:00:00') },
        ]) }) }) }) }) }),
      } as unknown as Model<Lead>,
    );
  }

  it('tính số liệu trên đợt đang thực hiện và gom việc cần xử lý', async () => {
    const result = await build().overview(admin);
    expect(result.counts).toEqual(expect.objectContaining({
      activeProjects: 2, projectsWithoutCycle: 1, openTasks: 4, overdue: 1, dueToday: 1,
      declined: 1, clientReview: 1, doneThisMonth: 7, onTimeRate: 75, lateThisMonth: 1,
    }));
    expect(result.attention.rescheduleRequests).toEqual([expect.objectContaining({ title: 'Hôm nay', needsMe: true })]);
    expect(result.attention.cycleDelays).toEqual([expect.objectContaining({ cycleName: 'Tháng 11', requestedBy: expect.objectContaining({ name: 'Minh Anh' }) })]);
    expect(result.attention.declinedTasks.map((task) => task.title)).toEqual(['Báo bận']);
    expect(result.clientWaits).toEqual([expect.objectContaining({ title: 'Chờ khách', waitingDays: 5 })]);
    expect(result.projects[0]).toEqual(expect.objectContaining({ name: 'Cà phê Mộc', total: 5, done: 1, overdue: 1, progress: 20 }));
    expect(result.leads).toEqual(expect.objectContaining({ newCount: 2, thisMonth: 5, recent: [expect.objectContaining({ brand: 'Spa Hoa Sen' })] }));
    expect(result.people[0]).toEqual(expect.objectContaining({ name: 'Hà', role: WorkspaceRole.Designer, open: 4, overdue: 1 }));
  });

  it('chỉ Admin xem được', async () => {
    await expect(build().overview({ ...admin, role: WorkspaceRole.Leader })).rejects.toBeInstanceOf(ForbiddenException);
  });
});
